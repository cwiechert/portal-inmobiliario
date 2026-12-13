"""Database schema and the sync that keeps it in line with the latest scrape."""
import logging
import os
from dataclasses import dataclass, field
from datetime import datetime

import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import (
    Boolean, CheckConstraint, Column, Connection, Date, DateTime, Engine, Float, ForeignKey,
    Integer, MetaData, Numeric, Table, Text, create_engine, exists, func, literal_column, select,
    text, update,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, insert

from portal_inmobiliario.paths import ENV_FILE

logger = logging.getLogger(__name__)

metadata = MetaData()

properties = Table(
    'property_data', metadata,
    Column('id', Text, primary_key=True),
    Column('title', Text),
    Column('price', Float),
    Column('currency', Text),
    Column('url', Text),
    Column('lat', Float),
    Column('lon', Float),
    Column('inserted_at', DateTime),
    Column('updated_at', DateTime),     # last time the content (hash) changed
    Column('hash', Text),
    Column('last_seen_at', DateTime),   # last scrape that included the listing
    Column('delisted_at', DateTime),    # NULL while the listing is still published
    Column('bedrooms', Integer),
    Column('bathrooms', Integer),
    Column('useful_area_m2', Float),
    Column('total_area_m2', Float),
    Column('attributes', ARRAY(Text)),
    Column('furnished', Boolean),
    Column('published_date_approx', Date),  # from the listing page ("Publicado hace 3 meses")
    # Zoning block the coordinates fall in (set by locations.py); NULL outside the loaded blocks.
    Column('location_id', Text, ForeignKey('geo_locations.block_id', ondelete='SET NULL'),
           index=True),
    # Monthly building fees ("gastos comunes") in pesos, exactly as the listing page states
    # them, junk included; NULL while the page was not read or states none. listings_v
    # decides which ones count.
    Column('common_expenses_clp', Integer),
    # The kind: the search a listing came from. Declared without a default, so a writer that
    # does not name it fails instead of storing a sale as a rent; migration 010 gives the
    # existing table one, and 011 takes it away.
    Column('operation', Text, nullable=False),      # 'rent' | 'sale'
    Column('property_type', Text, nullable=False),  # 'apartment' | 'house'
    Column('cover_id', Text),  # the cover's id on the portal's picture server, from the search card
    CheckConstraint("operation in ('rent', 'sale')", name='property_data_operation_check'),
    CheckConstraint("property_type in ('apartment', 'house')",
                    name='property_data_property_type_check'),
)

# Columns written straight from the search results (and therefore overwritten on update).
DATA_COLUMNS = [
    c.name for c in properties.columns
    if c.name not in (
        'inserted_at', 'updated_at', 'last_seen_at', 'delisted_at', 'published_date_approx',
        'location_id', 'common_expenses_clp',
        # Not content: the kind says where a listing was found, and the cover changes by itself.
        'operation', 'property_type', 'cover_id',
    )
]

# One row per version of a listing's content: a new row every time its hash changes.
property_history = Table(
    'property_history', metadata,
    Column('property_id', Text, ForeignKey('property_data.id', ondelete='CASCADE'),
           primary_key=True),
    Column('version', DateTime, primary_key=True),  # when this content was first seen
    *[Column(c.name, c.type) for c in properties.columns
      if c.name in DATA_COLUMNS and c.name != 'id'],
)

property_pictures = Table(
    'property_pictures', metadata,
    Column('property_id', Text, ForeignKey('property_data.id', ondelete='CASCADE'),
           primary_key=True),
    Column('position', Integer, primary_key=True),  # 0 = cover picture
    Column('source_id', Text, nullable=False),      # picture id on the portal's CDN
    Column('storage_path', Text, nullable=False),   # object path inside the bucket
    Column('content_type', Text, nullable=False),
    Column('size_bytes', Integer, nullable=False),
    Column('downloaded_at', DateTime, nullable=False),
)

# The kinds (an operation and a type) that are loaded: at most four rows. A listing first seen
# on its kind's first day has no known listing date.
listing_kinds = Table(
    'listing_kinds', metadata,
    Column('operation', Text, primary_key=True),
    Column('property_type', Text, primary_key=True),
    Column('first_day', Date, nullable=False),  # the date of the kind's first sync
)

# One row per listing whose own page was asked for: what the page gave, when, and how it went.
property_pages = Table(
    'property_pages', metadata,
    Column('property_id', Text, ForeignKey('property_data.id', ondelete='CASCADE'),
           primary_key=True),
    # Chile time: when the page was last read; for a page never read, when it was last asked for.
    Column('checked_at', DateTime, nullable=False),
    Column('status', Text, nullable=False),  # 'read' | 'gone' | 'failed'
    # Runs in a row that ended 'gone' or 'failed'.
    Column('attempts', Integer, nullable=False, server_default=text('0')),
    # The gallery in page order, as ids on the portal's picture server; never emptied again.
    Column('picture_ids', ARRAY(Text), nullable=False, server_default=text("'{}'")),
    Column('cover_at_read', Text),  # property_data.cover_id when the page was read
    Column('specs', JSONB),         # the page's specifications in page order: [[name, text], ...]
    CheckConstraint("status in ('read', 'gone', 'failed')", name='property_pages_status_check'),
)

# Daily value in CLP of one unit of each non-CLP listing currency.
exchange_rates = Table(
    'exchange_rates', metadata,
    Column('currency', Text, primary_key=True),    # same codes as property_data.currency
    Column('rate_date', Date, primary_key=True),
    Column('clp_value', Numeric(14, 4), nullable=False),
    Column('source', Text, nullable=False),
    Column('fetched_at', DateTime, nullable=False),
    CheckConstraint("currency in ('CLF', 'USD')", name='exchange_rates_currency_check'),
    CheckConstraint('clp_value > 0', name='exchange_rates_value_check'),
)

# SQL files from sql/migrations/ that have been applied (written by scripts/migrate.py).
schema_migrations = Table(
    'schema_migrations', metadata,
    Column('version', Text, primary_key=True),
    Column('filename', Text, nullable=False),
    Column('checksum', Text, nullable=False),
    Column('applied_at', DateTime, nullable=False),
)

# City blocks with their zoning (Plan Regulador Comunal), loaded by scripts/import_geo_data.py.
geo_locations = Table(
    'geo_locations', metadata,
    Column('block_id', Text, primary_key=True),  # census block code ("manzana_ent_i" in the source)
    Column('object_id', Integer),                # feature id in the source layer
    Column('region', Text),
    Column('commune', Text),
    Column('zone_name', Text),
    Column('permitted_uses', Text),
    Column('geometry', JSONB, nullable=False),   # GeoJSON geometry, WGS 84 (longitude, latitude)
)


# One row per pipeline run: when it ran and the rectangle it searched. The web app draws the
# latest one on its map, so the outline always matches what the scraper really covered.
search_runs = Table(
    'search_runs', metadata,
    Column('run_at', DateTime, primary_key=True),
    Column('lat_min', Float, nullable=False),
    Column('lat_max', Float, nullable=False),
    Column('lon_min', Float, nullable=False),
    Column('lon_max', Float, nullable=False),
    CheckConstraint('lat_min < lat_max and lon_min < lon_max', name='search_runs_area_check'),
)


@dataclass
class SyncResult:
    inserted: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: int = 0
    delisted: list[str] = field(default_factory=list)
    reappeared: list[str] = field(default_factory=list)


def get_engine() -> Engine:
    load_dotenv(ENV_FILE)
    url = os.getenv('DATABASE_URL')
    if not url:
        raise RuntimeError('DATABASE_URL is not set (add it to .env).')
    return create_engine(url, pool_pre_ping=True)


def create_missing_tables(engine: Engine) -> None:
    """Create any table defined here that doesn't exist yet (never alters existing ones)."""
    metadata.create_all(engine, checkfirst=True)


def sync_properties(
    conn: Connection,
    listings: pd.DataFrame,
    run_at: datetime,
    min_seen_ratio: float = 0.5,
) -> SyncResult:
    """Upsert the scraped listings and track which ones appeared or disappeared.

    - New listings are inserted.
    - Existing listings whose hash changed are updated (`updated_at = run_at`).
    - Every scraped listing gets `last_seen_at = run_at`; if it had been delisted,
      `delisted_at` is cleared.
    - Active listings missing from the scrape get `delisted_at = run_at`, unless the
      scrape returned fewer than `min_seen_ratio` of them (likely a partial failure).

    Runs on the caller's connection so the caller controls the transaction.
    """
    result = SyncResult()
    if listings.empty:
        logger.warning('No listings to sync; nothing will be marked as delisted.')
        return result

    df = listings.reindex(columns=DATA_COLUMNS)  # missing columns become NULL
    records = df.astype(object).where(df.notna(), None).to_dict('records')
    for record in records:
        record['inserted_at'] = run_at
    ids = [record['id'] for record in records]

    # Make sure current versions are in the history before the upsert overwrites them.
    record_history(conn)

    active_count = conn.execute(
        select(func.count()).select_from(properties).where(properties.c.delisted_at.is_(None))
    ).scalar_one()

    stmt = insert(properties)
    stmt = stmt.on_conflict_do_update(
        index_elements=[properties.c.id],
        set_={
            **{c: stmt.excluded[c] for c in DATA_COLUMNS if c != 'id'},
            'updated_at': run_at,
        },
        where=properties.c.hash.is_distinct_from(stmt.excluded.hash),
    ).returning(properties.c.id, literal_column('xmax = 0').label('is_insert'))

    for listing_id, is_insert in conn.execute(stmt, records):
        (result.inserted if is_insert else result.updated).append(listing_id)
    result.unchanged = len(records) - len(result.inserted) - len(result.updated)

    result.reappeared = list(conn.execute(
        update(properties)
        .where(properties.c.id.in_(ids), properties.c.delisted_at.is_not(None))
        .values(delisted_at=None)
        .returning(properties.c.id)
    ).scalars())

    conn.execute(
        update(properties).where(properties.c.id.in_(ids)).values(last_seen_at=run_at)
    )

    if active_count and len(ids) < min_seen_ratio * active_count:
        logger.warning(
            'Scrape returned %d listings but %d are active; skipping delisting.',
            len(ids), active_count,
        )
    else:
        result.delisted = list(conn.execute(
            update(properties)
            .where(properties.c.delisted_at.is_(None), properties.c.id.not_in(ids))
            .values(delisted_at=run_at)
            .returning(properties.c.id)
        ).scalars())

    versions = record_history(conn)

    logger.info(
        'Sync done: %d inserted, %d updated, %d unchanged, %d delisted, %d reappeared, '
        '%d versions recorded',
        len(result.inserted), len(result.updated), result.unchanged,
        len(result.delisted), len(result.reappeared), versions,
    )
    return result


def record_search_run(
    conn: Connection,
    run_at: datetime,
    lat_range: tuple[float, float],
    lon_range: tuple[float, float],
) -> None:
    """Save the rectangle this run searched. Runs on the caller's connection, like the sync."""
    conn.execute(insert(search_runs).values(
        run_at=run_at,
        lat_min=min(lat_range), lat_max=max(lat_range),
        lon_min=min(lon_range), lon_max=max(lon_range),
    ))


def record_history(conn: Connection) -> int:
    """Copy each listing's current version into property_history if it isn't there yet.

    A version is `updated_at` (or `inserted_at` if it never changed), so this is
    idempotent and also backfills listings that predate the history table.
    """
    version = func.coalesce(properties.c.updated_at, properties.c.inserted_at)
    content = [c for c in property_history.columns.keys() if c not in ('property_id', 'version')]
    missing = select(
        properties.c.id, version, *[properties.c[c] for c in content]
    ).where(~exists().where(
        property_history.c.property_id == properties.c.id,
        property_history.c.version == version,
    ))
    return conn.execute(
        insert(property_history).from_select(['property_id', 'version', *content], missing)
    ).rowcount

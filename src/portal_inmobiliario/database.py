"""Database schema and the sync that keeps it in line with the latest scrape."""
import logging
import os
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime

import pandas as pd
from dotenv import load_dotenv
from sqlalchemy import (
    BindParameter, Boolean, CheckConstraint, Column, ColumnElement, Connection, Date, DateTime,
    Engine, Float, ForeignKey, Integer, MetaData, Numeric, Table, Text, all_, and_, any_, cast,
    create_engine, exists, func, literal, literal_column, select, text, update,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, insert

from portal_inmobiliario.kinds import KINDS, Kind, loaded_kinds
from portal_inmobiliario.paths import ENV_FILE
from portal_inmobiliario.scraper import Found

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
    # them, junk included; NULL while the page was not read or states none. all_listings_v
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

# A sync that saw fewer than this share of the listed listings that one of the last two of its
# kind saw ends none: the search, not the portal, is what lost them. Not of all the listed ones:
# those that such a sync leaves are among them, so after a few the share could never be reached
# again. And not of the last sync alone: it may be the one that lost them.
MIN_SEEN_SHARE = 0.9
# The listings of one search that may be stored under another kind: this many, or this share of
# them when that is more. Above it the portal answered another search.
ALLOWED_OF_ANOTHER_KIND = (5, 0.01)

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


# One row per run that synced a kind: when it ran and the rectangle it searched. The web app draws the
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
    """What the sync of one kind did."""
    inserted: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    unchanged: int = 0
    delisted: list[str] = field(default_factory=list)
    reappeared: list[str] = field(default_factory=list)
    seen: set[str] = field(default_factory=set)  # the listings of this kind in the search
    # Listings stored under another kind that came as a card of this one, with the stored kind.
    of_another_kind: dict[str, Kind] = field(default_factory=dict)
    covers_changed: int = 0
    # Why no listing was ended: the search missed too many. Empty when the sync was complete.
    incomplete: str = ''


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
    conn: Connection, listings: pd.DataFrame, found: Found, run_at: datetime, kind: Kind
) -> SyncResult:
    """Bring the stored listings of a kind in line with what its search gave.

    - New listings are inserted.
    - Stored listings whose hash changed are updated (`updated_at = run_at`).
    - Every listing seen gets `last_seen_at = run_at`, and `delisted_at` is cleared if it had
      been delisted. `found` also holds the ids that came inside a group of results: they were
      seen, and nothing else of them is written.
    - Listed listings of the kind that were not seen get `delisted_at = run_at`, unless the
      search missed too many: `incomplete` then says why none was.

    No row of another kind is read or written, but for the few that this search gave under this
    kind: they are left to `move_kinds`. Runs on the caller's connection, so the caller
    controls the transaction: an exception must undo all of it.
    """
    if listings.empty:
        raise RuntimeError('the search gave no listing')

    result = SyncResult(seen=found.seen_ids)
    stored = {
        row.id: row for row in conn.execute(
            select(properties.c.id, properties.c.operation, properties.c.property_type,
                   properties.c.cover_id)
            .where(properties.c.id == any_(_ids(result.seen)))
        )
    }
    others = {
        row.id: Kind(row.operation, row.property_type) for row in stored.values()
        if Kind(row.operation, row.property_type) != kind
    }
    least, share = ALLOWED_OF_ANOTHER_KIND
    if len(others) > max(least, share * len(result.seen)):
        raise RuntimeError(
            f'{len(others)} of {len(result.seen)} listings are stored under another kind: the '
            'portal answered another search'
        )
    result.of_another_kind = {
        listing_id: others[listing_id] for listing_id in listings['id'] if listing_id in others
    }
    result.seen -= others.keys()
    listings = listings[~listings['id'].isin(others.keys())]

    if kind not in loaded_kinds(conn):
        _check_first_search(conn, found)

    # Make sure current versions are in the history before the upsert overwrites them.
    record_history(conn)

    of_kind = _of_kind(kind)
    listed = and_(of_kind, properties.c.delisted_at.is_(None))
    last_syncs = (
        select(properties.c.last_seen_at).where(listed).distinct()
        .order_by(properties.c.last_seen_at.desc()).limit(2).subquery()
    )
    seen_before = conn.execute(
        select(func.count()).where(listed, properties.c.last_seen_at.in_(select(last_syncs)))
    ).scalar_one()

    records = _records(listings)
    if records:
        stmt = insert(properties)
        stmt = stmt.on_conflict_do_update(
            index_elements=[properties.c.id],
            set_={
                **{c: stmt.excluded[c] for c in DATA_COLUMNS if c != 'id'},
                'updated_at': run_at,
            },
            where=properties.c.hash.is_distinct_from(stmt.excluded.hash),
        ).returning(properties.c.id, literal_column('xmax = 0').label('is_insert'))
        for listing_id, is_insert in conn.execute(
            stmt, [record | {'inserted_at': run_at} for record in records]
        ):
            (result.inserted if is_insert else result.updated).append(listing_id)
    result.unchanged = len(records) - len(result.inserted) - len(result.updated)

    seen = properties.c.id == any_(_ids(result.seen))
    result.reappeared = list(conn.execute(
        update(properties)
        .where(of_kind, seen, properties.c.delisted_at.is_not(None))
        .values(delisted_at=None)
        .returning(properties.c.id)
    ).scalars())
    conn.execute(update(properties).where(of_kind, seen).values(last_seen_at=run_at))

    # The cover is not content, so the upsert does not write it on a listing that is stored. A
    # card without one leaves the stored one.
    covers = {
        record['id']: record['cover_id'] for record in records
        if record['cover_id'] and record['id'] in stored
        and record['cover_id'] != stored[record['id']].cover_id
    }
    result.covers_changed = sum(stored[listing_id].cover_id is not None for listing_id in covers)
    if covers:
        card = (
            func.unnest(_ids(covers), _ids(covers.values()))
            .table_valued('id', 'cover_id').render_derived()
        )
        conn.execute(
            update(properties).where(properties.c.id == card.c.id)
            .values(cover_id=card.c.cover_id)
        )

    if found.short:
        result.incomplete = (
            f'the search gave {len(found.seen_ids)} listings where the portal declares '
            f'{found.declared}'
        )
    elif len(result.seen) < MIN_SEEN_SHARE * seen_before:
        result.incomplete = (
            f'the search gave {len(result.seen)} listings and the last ones {seen_before}'
        )
    else:
        result.delisted = list(conn.execute(
            update(properties)
            .where(of_kind, properties.c.delisted_at.is_(None),
                   properties.c.id != all_(_ids(result.seen)))
            .values(delisted_at=run_at)
            .returning(properties.c.id)
        ).scalars())

    conn.execute(
        insert(listing_kinds)
        .values(operation=kind.operation, property_type=kind.property_type,
                first_day=run_at.date())
        .on_conflict_do_nothing()
    )
    versions = record_history(conn)

    logger.info(
        '%s: %d declared, %d seen (%d only wrapped, %d of them not stored), %d search pages; '
        '%d inserted, %d updated, %d unchanged, %d ended, %d reappeared, %d of another kind; '
        '%d covers changed, %d versions recorded',
        kind.slug, found.declared, len(found.seen_ids), len(found.wrapped_ids),
        len(found.wrapped_ids - stored.keys()), found.pages,
        len(result.inserted), len(result.updated), result.unchanged, len(result.delisted),
        len(result.reappeared), len(others), result.covers_changed, versions,
    )
    if result.incomplete:
        logger.error('%s: no listing was ended, because %s', kind.slug, result.incomplete)
    return result


def _check_first_search(conn: Connection, found: Found) -> None:
    """Raise when the first search of a kind must not be stored.

    What it misses would be found on a later day and look new. And while the kind has a
    default in the table, a pipeline from before the kinds could still write: it would end
    every listing of the kinds it does not know.
    """
    if found.short:
        raise RuntimeError(
            f'a first search has to be whole, and this one gave {len(found.seen_ids)} listings '
            f'where the portal declares {found.declared}'
        )
    has_default = conn.execute(text(
        "select column_default is not null from information_schema.columns where "
        "table_schema = 'public' and table_name = 'property_data' and column_name = 'operation'"
    )).scalar_one()
    if has_default:
        raise RuntimeError('migration 011 has to be applied before another kind is stored')


def move_kinds(
    conn: Connection, synced: dict[Kind, SyncResult], run_at: datetime
) -> list[str]:
    """Give the listings that changed kind their new one, once every kind of a run is synced.

    A listing changes when its card came in the search of another kind and the search of its
    own, in the same run, was complete and did not give it. No version is written: the kind is
    not content. Its price and the rest come with the next sync of its new kind, so until then a
    rent that is now a sale is stored as a sale at its rent. Returns the ids.
    """
    moved = []
    for kind, result in synced.items():
        for listing_id, stored_kind in result.of_another_kind.items():
            own = synced.get(stored_kind)
            if own is None or own.incomplete or listing_id in own.seen:
                continue
            conn.execute(
                update(properties).where(properties.c.id == listing_id)
                .values(operation=kind.operation, property_type=kind.property_type,
                        delisted_at=None, last_seen_at=run_at)
            )
            logger.warning('%s changed from %s to %s', listing_id, stored_kind.slug, kind.slug)
            moved.append(listing_id)
    return moved


def changed_content(conn: Connection, listings: pd.DataFrame) -> dict[str, list[str]]:
    """The stored listings whose hash differs from the scraped one, with the columns that do.

    A listing with no column is one whose content is equal and whose hash is computed in
    another way.
    """
    scraped = {record['id']: record for record in _records(listings)}
    rows = conn.execute(
        select(*[properties.c[name] for name in DATA_COLUMNS])
        .where(properties.c.id == any_(_ids(scraped)))
    ).mappings()
    return {
        row['id']: [
            name for name in DATA_COLUMNS
            if name != 'hash' and row[name] != scraped[row['id']][name]
        ]
        for row in rows if row['hash'] != scraped[row['id']]['hash']
    }


def searched_kinds(conn: Connection, day: date) -> list[Kind]:
    """The kinds that were searched on `day`."""
    rows = conn.execute(
        select(properties.c.operation, properties.c.property_type)
        .group_by(properties.c.operation, properties.c.property_type)
        .having(cast(func.max(properties.c.last_seen_at), Date) == day)
    )
    searched = {tuple(row) for row in rows}
    return [kind for kind in KINDS if (kind.operation, kind.property_type) in searched]


def _records(listings: pd.DataFrame) -> list[dict]:
    """The rows of the scraped listings as the database takes them: a missing value is None."""
    df = listings.reindex(columns=[*DATA_COLUMNS, 'operation', 'property_type', 'cover_id'])
    return df.astype(object).where(df.notna(), None).to_dict('records')


def _of_kind(kind: Kind) -> ColumnElement[bool]:
    return and_(
        properties.c.operation == kind.operation, properties.c.property_type == kind.property_type
    )


def _ids(values: Iterable[str]) -> BindParameter:
    """Texts as one array value: a search of sales gives more than ten thousand."""
    return literal(list(values), ARRAY(Text))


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

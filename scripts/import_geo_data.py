"""Load the zoning blocks in data/geo/ into geo_locations and link every listing to its block.

    python scripts/import_geo_data.py

Reads every .geojson file in data/geo/ (one per commune, exported from the "PRC Región
Metropolitana Manzanas" layer) and makes the table hold exactly those blocks. Safe to run again,
for example after adding the file of another commune; nothing is written if a file fails a check.

Needs migration 006 (python scripts/migrate.py), which adds property_data.location_id.
"""
import logging
from pathlib import Path

import geopandas as gpd
import pandas as pd
from shapely.geometry import mapping
from sqlalchemy import Engine, delete
from sqlalchemy.dialects.postgresql import insert

from portal_inmobiliario.database import create_missing_tables, geo_locations, get_engine
from portal_inmobiliario.locations import assign_locations
from portal_inmobiliario.paths import GEO_DIR

logger = logging.getLogger(__name__)

CRS = 'EPSG:4326'  # WGS 84 longitude/latitude: what GeoJSON and web maps use
AREA_TYPES = {'Polygon', 'MultiPolygon'}

# Property in the source files -> column of geo_locations.
COLUMNS = {
    'manzana_ent_i': 'block_id',
    'objectid': 'object_id',
    'region': 'region',
    'comuna': 'commune',
    'nombre_zona': 'zone_name',
    'uperm': 'permitted_uses',
}


def read_blocks(geo_dir: Path = GEO_DIR) -> gpd.GeoDataFrame:
    """Read every GeoJSON file in the folder into one frame with the table's column names."""
    paths = sorted(geo_dir.glob('*.geojson'))
    if not paths:
        raise FileNotFoundError(f'No .geojson files in {geo_dir}')

    frames = []
    for path in paths:
        frame = gpd.read_file(path, columns=list(COLUMNS))
        missing = set(COLUMNS) - set(frame.columns)  # read_file skips unknown columns silently
        if missing:
            raise ValueError(f'{path.name} has no {sorted(missing)}')
        frames.append(frame.to_crs(CRS))
        logger.info('%s: %d blocks', path.name, len(frame))

    blocks = pd.concat(frames, ignore_index=True).rename(columns=COLUMNS)
    validate_blocks(blocks)
    return blocks


def validate_blocks(blocks: gpd.GeoDataFrame) -> None:
    """Raise if any block cannot be stored as it is, so a bad file never replaces good data."""
    problems = []
    if blocks.empty:
        problems.append('no blocks')

    block_ids = blocks['block_id']
    if block_ids.isna().any():
        problems.append(f'{int(block_ids.isna().sum())} blocks without block_id')
    repeated = sorted(set(block_ids[block_ids.duplicated()].dropna()))
    if repeated:
        problems.append(f'{len(repeated)} repeated block_id values (for example {repeated[:5]})')

    geometry = blocks.geometry
    unusable = geometry.isna() | geometry.is_empty | ~geometry.is_valid
    if unusable.any():
        problems.append(f'{int(unusable.sum())} missing, empty or invalid geometries')
    other_types = set(geometry.geom_type.dropna()) - AREA_TYPES
    if other_types:
        problems.append(f'geometries that are not areas: {sorted(other_types)}')

    if problems:
        raise ValueError('Blocks not loaded: ' + '; '.join(problems))


def to_records(blocks: gpd.GeoDataFrame) -> list[dict]:
    """One dict per row of geo_locations: missing values as None, geometry as GeoJSON."""
    attributes = blocks.drop(columns='geometry')
    records = attributes.astype(object).where(attributes.notna(), None).to_dict('records')
    for record, geometry in zip(records, blocks.geometry, strict=True):
        record['geometry'] = mapping(geometry)
    return records


def sync_blocks(engine: Engine, blocks: gpd.GeoDataFrame) -> int:
    """Make geo_locations hold exactly these blocks; return how many were written.

    Blocks are upserted rather than deleted and inserted again, so the listings that point at
    them keep their location_id. Blocks that are no longer in the files are removed, which
    clears the location_id of their listings. One transaction: a failure changes nothing.
    """
    records = to_records(blocks)
    upsert = insert(geo_locations)
    # RETURNING makes SQLAlchemy send the rows in batches of 1,000; an upsert without it goes one
    # row per round trip, which takes minutes for 3,000 blocks.
    upsert = upsert.on_conflict_do_update(
        index_elements=[geo_locations.c.block_id],
        set_={c.name: upsert.excluded[c.name] for c in geo_locations.columns if not c.primary_key},
    ).returning(geo_locations.c.block_id)
    with engine.begin() as conn:
        conn.execute(upsert, records)
        removed = conn.execute(
            delete(geo_locations)
            .where(geo_locations.c.block_id.not_in([record['block_id'] for record in records]))
        ).rowcount
    logger.info('geo_locations: %d blocks written, %d removed', len(records), removed)
    return len(records)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format='%(message)s')
    blocks = read_blocks()  # read and check everything before touching the database
    engine = get_engine()
    create_missing_tables(engine)
    sync_blocks(engine, blocks)
    assign_locations(engine)


if __name__ == '__main__':
    main()

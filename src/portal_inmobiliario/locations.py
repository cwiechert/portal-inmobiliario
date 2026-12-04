"""Link each listing to the zoning block (geo_locations) its coordinates fall in."""
import logging

import geopandas as gpd
import pandas as pd
from shapely.geometry import shape
from sqlalchemy import Engine, Text, column, select, update, values

from portal_inmobiliario.database import geo_locations, properties

logger = logging.getLogger(__name__)

CRS = 'EPSG:4326'          # longitude/latitude, as stored for listings and blocks
METRIC_CRS = 'EPSG:32719'  # UTM zone 19S: distances in metres around Santiago
MAX_SNAP_METERS = 30       # the portal often places a listing on the street in front of it


def match_blocks(listings: pd.DataFrame, blocks: pd.DataFrame) -> pd.Series:
    """Return the block_id of each listing (missing when it has none), indexed like `listings`.

    A listing gets the block that contains its point or, failing that, the nearest block within
    MAX_SNAP_METERS. `listings` needs lat and lon; `blocks` needs block_id and geometry (GeoJSON,
    as stored in geo_locations).
    """
    areas = gpd.GeoDataFrame(
        {'block_id': blocks['block_id']},
        geometry=gpd.GeoSeries(blocks['geometry'].map(shape), crs=CRS),
    ).to_crs(METRIC_CRS)
    located = listings.dropna(subset=['lat', 'lon'])
    points = gpd.GeoDataFrame(
        geometry=gpd.points_from_xy(located['lon'], located['lat'], crs=CRS), index=located.index,
    ).to_crs(METRIC_CRS)

    # A point inside a block is at distance 0, so one nearest-neighbour join covers both rules.
    nearest = gpd.sjoin_nearest(
        points, areas, how='left', max_distance=MAX_SNAP_METERS, distance_col='meters',
    )
    # Two blocks at the same distance give two rows: keep the lowest id so every run agrees.
    nearest = nearest.sort_values('block_id')
    nearest = nearest[~nearest.index.duplicated()]

    inside = int((nearest['meters'] == 0).sum())
    snapped = int((nearest['meters'] > 0).sum())
    logger.info(
        '%d listings: %d inside a block, %d within %d m of one, %d with no block',
        len(listings), inside, snapped, MAX_SNAP_METERS, len(listings) - inside - snapped,
    )
    return nearest['block_id'].reindex(listings.index)


def assign_locations(engine: Engine) -> int:
    """Recompute property_data.location_id for every listing; return how many rows changed.

    Everything is recomputed on each call, so new listings, listings whose coordinates changed
    and reloaded blocks are all picked up. Only the rows whose value changed are written.
    """
    with engine.connect() as conn:
        blocks = pd.read_sql(select(geo_locations.c.block_id, geo_locations.c.geometry), conn)
        listings = pd.read_sql(
            select(properties.c.id, properties.c.lat, properties.c.lon, properties.c.location_id),
            conn,
        )
    if blocks.empty:
        logger.warning(
            'geo_locations is empty (run scripts/import_geo_data.py); nothing was changed'
        )
        return 0

    matched = match_blocks(listings, blocks)
    # Compared as text because two missing values never count as equal.
    changed = listings['location_id'].fillna('') != matched.fillna('')
    if not changed.any():
        logger.info('No location changed')
        return 0

    new_rows = [
        (listing_id, None if pd.isna(block_id) else block_id)
        for listing_id, block_id in zip(listings.loc[changed, 'id'], matched[changed], strict=True)
    ]
    new = values(column('id', Text), column('location_id', Text), name='new').data(new_rows)
    with engine.begin() as conn:
        conn.execute(
            update(properties)
            .where(properties.c.id == new.c.id)
            .values(location_id=new.c.location_id)
        )
    logger.info('%d locations updated', len(new_rows))
    return len(new_rows)

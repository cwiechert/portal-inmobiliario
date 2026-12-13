"""Back up favorites, discards and notes to backups/user_listing_state_YYYYMMDD.csv.

Run it before rolling back migration 002, or any time a copy of the personal marks is wanted.
An existing backup is never replaced: a second export on the same day gets the time in its name.
"""
import logging
from pathlib import Path

import pandas as pd
from sqlalchemy import text

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import get_engine
from portal_inmobiliario.paths import BACKUP_DIR

logger = logging.getLogger(__name__)



def export_user_state() -> Path:
    with get_engine().connect() as conn:
        rows = pd.read_sql(
            text('select * from public.user_listing_state order by user_id, property_id'), conn
        )
    BACKUP_DIR.mkdir(exist_ok=True)
    now = now_in_chile()
    path = BACKUP_DIR / f'user_listing_state_{now:%Y%m%d}.csv'
    if path.exists():
        path = BACKUP_DIR / f'user_listing_state_{now:%Y%m%d_%H%M%S}.csv'
    rows.to_csv(path, index=False, encoding='utf-8', mode='x')  # 'x' fails rather than overwrite
    if rows.empty:
        logger.warning('The table is empty: %s only has the header row', path)
    else:
        logger.info('%d rows written to %s', len(rows), path)
    return path


if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(message)s')
    export_user_state()

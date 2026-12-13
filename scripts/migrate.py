"""Apply the SQL files in sql/migrations/ in name order, once each.

    python scripts/migrate.py --status    read-only: applied and pending files, changed checksums
    python scripts/migrate.py --dry-run   read-only: pending file names
    python scripts/migrate.py             create missing tables, then apply pending files

Applied files are recorded in schema_migrations. Never edit an applied file: add a new one.
Do not run this while a pipeline run is in progress: the "Daily sync" workflow, or a local
fetch_data.py or listing_details.py.
"""
import argparse
import logging
from hashlib import sha256
from pathlib import Path

from sqlalchemy import Engine, inspect, select

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import create_missing_tables, get_engine, schema_migrations
from portal_inmobiliario.paths import MIGRATIONS_DIR

logger = logging.getLogger(__name__)

# DDL fails cleanly instead of queueing behind a pipeline run. Kept below the server's
# deadlock_timeout (1s): if the two ever wait on each other, the migration gives up first and
# rolls back, and the pipeline carries on.
LOCK_TIMEOUT = '500ms'


def checksum(sql: str) -> str:
    """Hash that does not depend on the line endings of the working copy."""
    return sha256(sql.replace('\r\n', '\n').encode('utf-8')).hexdigest()


def migration_files() -> list[Path]:
    return sorted(MIGRATIONS_DIR.glob('*.sql'))


def applied_migrations(engine: Engine) -> dict[str, str]:
    """Return {version: checksum}; empty if the tracking table does not exist yet."""
    if not inspect(engine).has_table(schema_migrations.name):
        return {}
    with engine.connect() as conn:
        rows = conn.execute(select(schema_migrations.c.version, schema_migrations.c.checksum))
        return {version: digest for version, digest in rows}


def pending_migrations(engine: Engine) -> list[Path]:
    applied = applied_migrations(engine)
    return [path for path in migration_files() if _version(path) not in applied]


def log_status(engine: Engine) -> None:
    applied = applied_migrations(engine)
    for path in migration_files():
        version = _version(path)
        if version not in applied:
            logger.info('pending  %s', path.name)
        elif applied[version] != checksum(path.read_text(encoding='utf-8')):
            logger.warning('CHANGED  %s (edited after it was applied)', path.name)
        else:
            logger.info('applied  %s', path.name)


def apply_pending(engine: Engine) -> int:
    """Apply every pending file, each in its own transaction; return how many were applied."""
    create_missing_tables(engine)
    pending = pending_migrations(engine)
    for path in pending:
        sql = path.read_text(encoding='utf-8')
        logger.info('applying %s', path.name)
        with engine.begin() as conn:
            # The raw driver cursor runs the whole file as is: no bind parameters, so a "%"
            # in the SQL is never treated as a placeholder.
            cursor = conn.connection.cursor()
            cursor.execute(f"set local lock_timeout = '{LOCK_TIMEOUT}'")
            cursor.execute(sql)
            cursor.close()
            conn.execute(schema_migrations.insert().values(
                version=_version(path),
                filename=path.name,
                checksum=checksum(sql),
                applied_at=now_in_chile(),
            ))
    logger.info('%d migration(s) applied', len(pending))
    return len(pending)


def _version(path: Path) -> str:
    return path.name.split('_', 1)[0]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--status', action='store_true', help='list applied and pending files')
    group.add_argument('--dry-run', action='store_true', help='list the files that would run')
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format='%(message)s')
    engine = get_engine()

    if args.status:
        log_status(engine)
    elif args.dry_run:
        for path in pending_migrations(engine):
            logger.info('would apply %s', path.name)
    else:
        apply_pending(engine)


if __name__ == '__main__':
    main()

"""Search the listings of each kind, sync them into the database and read the new ones' pages.

    python scripts/fetch_data.py [--kinds K [K ...]] [--max-pages N] [--dry-run]

    --kinds         the kinds to search; the loaded ones when it is left out, which is the daily
                    run. The first search of a kind is the one that loads it, so it is named.
    --max-pages N   how many listing pages to ask for at most (0: none)
    --dry-run       search, say what the sync would change, and write nothing
"""
import argparse
import logging
import os
from collections import Counter
from datetime import datetime, timedelta

from sqlalchemy import Engine

from portal_inmobiliario.awake import keep_awake
from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import (
    SyncResult, changed_content, create_missing_tables, get_engine, move_kinds,
    record_search_run, searched_kinds, sync_properties,
)
from portal_inmobiliario.exchange_rates import check_rates_fresh, sync_exchange_rates
from portal_inmobiliario.kinds import KINDS, Kind, loaded_kinds, parse_kinds
from portal_inmobiliario.listing_details import read_listing_pages
from portal_inmobiliario.locations import assign_locations
from portal_inmobiliario.portal_client import PortalClient
from portal_inmobiliario.scraper import (
    SEARCH_FILTERS, SEARCH_LAT_RANGE, SEARCH_LON_RANGE, SearchLimitError, check_rectangle,
    clean_listings, search_kind,
)

logger = logging.getLogger(__name__)

# The pages a run asks for unless --max-pages says otherwise: more than the new listings of a
# day (some 400 in mid-December 2026), and a bound on what a run can spend of the proxy.
MAX_PAGES_PER_RUN = 500
# How long after its start a run goes on reading pages: the job on GitHub is cut at 120 minutes.
PAGES_UNTIL = timedelta(minutes=90)
# A scheduled run leaves out a kind searched this shortly before it. Hours and not the date:
# GitHub starts the job up to 17 hours late, and the workflow's second hour falls past midnight.
SEARCHED_LATELY = timedelta(hours=8)
MAX_CHANGES_LISTED = 50  # the changed listings a dry run names one by one


def main() -> int:
    """Run the pipeline; returns the exit code."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        '--kinds', nargs='+', metavar='K',
        help=f'the kinds to search ({" ".join(kind.slug for kind in KINDS)}); '
             'the loaded ones when it is left out',
    )
    parser.add_argument(
        '--max-pages', type=int, default=MAX_PAGES_PER_RUN, metavar='N',
        help='how many listing pages to ask for at most (default: %(default)s; 0: none)',
    )
    parser.add_argument(
        '--dry-run', action='store_true',
        help='search, say what the sync would change, and write nothing',
    )
    args = parser.parse_args()
    if args.max_pages < 0:
        parser.error('--max-pages takes no negative number')
    try:
        named = parse_kinds(args.kinds) if args.kinds else None
    except ValueError as error:
        parser.error(str(error))

    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    with keep_awake():
        return run(named, args.max_pages, args.dry_run)


def run(named: list[Kind] | None, max_pages: int, dry_run: bool) -> int:
    run_at = now_in_chile()
    engine = get_engine()
    if not dry_run:
        create_missing_tables(engine)

    kinds = _kinds_to_search(engine, named, run_at)
    if not kinds:
        logger.info('Every kind of this run was searched a few hours ago: nothing to do')
        return 0
    synced, failed = _search_and_sync(engine, kinds, run_at, dry_run)
    if dry_run:
        logger.info('Dry run: nothing was written')
        return _exit_code(failed, [])

    with engine.begin() as conn:
        moved = move_kinds(conn, synced, run_at)
    if synced:
        with engine.begin() as conn:
            record_search_run(conn, run_at, SEARCH_LAT_RANGE, SEARCH_LON_RANGE)

    # The searches are already committed: a failing rates source must not undo or block them.
    try:
        sync_exchange_rates(engine)
    except Exception:
        logger.exception('Exchange rates were not updated')

    # Each of these goes on when the one before failed, and the rates are checked last, so
    # everything is saved before a stale one fails the run (and alerts by email).
    steps = [('the zoning blocks', lambda: assign_locations(engine))]
    if max_pages:
        steps.append(('the listing pages', lambda: read_listing_pages(
            engine, kinds, max_pages, deadline=run_at + PAGES_UNTIL
        )))
    steps.append(('the exchange rates', lambda: check_rates_fresh(engine)))
    for name, step in steps:
        try:
            step()
        except Exception:
            logger.exception('A step ended with an error: %s', name)
            failed.append(name)
    return _exit_code(failed, moved)


def _kinds_to_search(
    engine: Engine, named: list[Kind] | None, run_at: datetime
) -> list[Kind]:
    """The kinds of this run: the named ones, or else the loaded ones.

    A run that a schedule started leaves out those searched in the hours before it: the workflow
    has a second hour, for the days on which the first does not start. One that is started
    again from the Actions page ("Re-run") is still a scheduled one for GitHub, but somebody
    asked for it: it does everything.
    """
    with engine.connect() as conn:
        kinds = loaded_kinds(conn) if named is None else named
        if not kinds:
            raise SystemExit('No kind is loaded yet: name the ones to search with --kinds')
        by_schedule = os.getenv('GITHUB_EVENT_NAME') == 'schedule'
        if by_schedule and os.getenv('GITHUB_RUN_ATTEMPT', '1') == '1':
            done = searched_kinds(conn, run_at - SEARCHED_LATELY)
            kinds = [kind for kind in kinds if kind not in done]
    return kinds


def _search_and_sync(
    engine: Engine, kinds: list[Kind], run_at: datetime, dry_run: bool
) -> tuple[dict[Kind, SyncResult], list[str]]:
    """Search and sync each kind, in a transaction of its own, and say which ones failed.

    A kind that fails leaves its listings as they were, and the next one goes on. One whose
    search came short is stored, ends no listing, and counts as failed too.
    """
    synced: dict[Kind, SyncResult] = {}
    failed: list[str] = []
    with PortalClient() as portal:
        for place, kind in enumerate(kinds):
            try:
                synced[kind] = _sync_kind(engine, portal, kind, run_at, dry_run)
            except SearchLimitError:
                # The next kinds would only spend more.
                logger.exception('%s failed, and the searches end here', kind.slug)
                failed += [later.slug for later in kinds[place:]]
                break
            except Exception:
                logger.exception('%s failed: its listings stay as they were', kind.slug)
                failed.append(kind.slug)
            else:
                if synced[kind].incomplete:
                    failed.append(kind.slug)
    return synced, failed


def _sync_kind(
    engine: Engine, portal: PortalClient, kind: Kind, run_at: datetime, dry_run: bool
) -> SyncResult:
    found = search_kind(
        portal, kind, SEARCH_FILTERS, SEARCH_LAT_RANGE, SEARCH_LON_RANGE, log_totals=dry_run
    )
    listings = clean_listings(found.cards, kind)
    check_rectangle(listings, SEARCH_LAT_RANGE, SEARCH_LON_RANGE)
    with engine.connect() as conn:
        if dry_run:
            _log_changes(kind, changed_content(conn, listings))
        result = sync_properties(conn, listings, found, run_at, kind)
        if dry_run:
            conn.rollback()
        else:
            conn.commit()
    return result


def _log_changes(kind: Kind, changed: dict[str, list[str]]) -> None:
    """Say which stored listings have another hash now, and in which columns they differ."""
    columns = {
        listing_id: ', '.join(names) or 'no column: the hash is computed in another way'
        for listing_id, names in changed.items()
    }
    for listing_id, names in list(columns.items())[:MAX_CHANGES_LISTED]:
        logger.info('%s: %s differs in %s', kind.slug, listing_id, names)
    logger.info(
        '%s: %d stored listings have another content (%s)', kind.slug, len(columns),
        '; '.join(f'{names} {n}' for names, n in Counter(columns.values()).most_common())
        or 'none',
    )


def _exit_code(failed: list[str], moved: list[str]) -> int:
    """1 when something failed or a listing changed kind, so that the run is looked at."""
    if failed:
        logger.error('This run failed in: %s', ', '.join(failed))
    if moved:
        logger.error('These listings changed kind: %s', ', '.join(moved))
    return int(bool(failed or moved))


if __name__ == '__main__':
    raise SystemExit(main())

"""Scrape the current listings and sync them into the database."""
import logging

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import (
    create_missing_tables, get_engine, record_search_run, sync_properties,
)
from portal_inmobiliario.exchange_rates import check_rates_fresh, sync_exchange_rates
from portal_inmobiliario.listing_details import download_listing_details
from portal_inmobiliario.locations import assign_locations
from portal_inmobiliario.scraper import (
    SEARCH_LAT_RANGE, SEARCH_LON_RANGE, clean_listings, fetch_listings,
)

logger = logging.getLogger(__name__)

SEARCH_FILTERS = {
    'min_price': 900_000,
    'min_bedrooms': 1,
    'furnished_only': False,
}


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    run_at = now_in_chile()
    engine = get_engine()
    create_missing_tables(engine)

    listings = clean_listings(
        fetch_listings(**SEARCH_FILTERS, lat_range=SEARCH_LAT_RANGE, lon_range=SEARCH_LON_RANGE)
    )
    with engine.begin() as conn:
        sync_properties(conn, listings, run_at)
        record_search_run(conn, run_at, SEARCH_LAT_RANGE, SEARCH_LON_RANGE)

    # The scrape is already committed: a failing rates source must not undo or block it.
    try:
        sync_exchange_rates(engine)
    except Exception:
        logger.exception('Exchange rates were not updated')

    # Before the listing pages: the blocks need nothing from them, and they are the step most
    # likely to fail.
    assign_locations(engine)
    download_listing_details(engine)

    # Last, so everything above is saved before a stale rate fails the run (and alerts by email).
    check_rates_fresh(engine)


if __name__ == '__main__':
    main()

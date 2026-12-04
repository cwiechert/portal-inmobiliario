"""Scrape the current listings and sync them into the database."""
import logging
from datetime import datetime

from database import create_missing_tables, get_engine, sync_properties
from listing_details import download_listing_details
from scraper import clean_listings, fetch_listings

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
    run_at = datetime.now()
    engine = get_engine()
    create_missing_tables(engine)

    listings = clean_listings(fetch_listings(**SEARCH_FILTERS))
    with engine.begin() as conn:
        sync_properties(conn, listings, run_at)

    download_listing_details(engine)


if __name__ == '__main__':
    main()

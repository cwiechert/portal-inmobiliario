"""Store the daily CLP value of the UF (CLF) and the US dollar, from mindicador.cl.

The web app's views convert every price with the latest stored rate, so a failure here never
blocks the scrape: the previous value keeps being used until the next successful run.
"""
import logging
import time
from datetime import date, datetime
from decimal import Decimal

import requests
from sqlalchemy import Engine, func, select
from sqlalchemy.dialects.postgresql import insert

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import create_missing_tables, exchange_rates, get_engine

logger = logging.getLogger(__name__)

API_URL = 'https://mindicador.cl/api'
INDICATORS = {'CLF': 'uf', 'USD': 'dolar'}  # listing currency -> indicator name in the API
SOURCE = 'mindicador.cl'
MAX_ATTEMPTS = 3
REQUEST_TIMEOUT = 15
STALE_AFTER_DAYS = 7


def parse_series(payload: dict) -> list[tuple[date, Decimal]]:
    """Turn the API payload into (date, CLP value) pairs.

    Dates come as Chilean midnight expressed in UTC ("2026-12-04T03:00:00.000Z"), so the first
    10 characters are the Chilean date.
    """
    return [
        (date.fromisoformat(item['fecha'][:10]), Decimal(str(item['valor'])))
        for item in payload['serie']
    ]


def fetch_series(session: requests.Session, indicator: str) -> dict:
    """Download the recent values (about a month) of one indicator, retrying on failure."""
    def get() -> dict:
        response = session.get(f'{API_URL}/{indicator}', timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
        return response.json()

    for attempt in range(1, MAX_ATTEMPTS):
        try:
            return get()
        except requests.RequestException as e:
            logger.warning('%s: attempt %d failed (%s), retrying', indicator, attempt, e)
            time.sleep(2 * attempt)
    return get()


def sync_exchange_rates(engine: Engine) -> int:
    """Upsert the recent rates of every currency; return how many rows were written.

    Each currency is fetched, parsed and stored on its own: whatever goes wrong with one
    (network, an unexpected payload, the database) is logged and the next one still runs.
    """
    stored = 0
    fetched_at = now_in_chile()
    with requests.Session() as session:
        for currency, indicator in INDICATORS.items():
            try:
                stored += _sync_currency(engine, session, currency, indicator, fetched_at)
            except Exception:
                logger.exception('%s: rates were not updated', currency)
    return stored


def _sync_currency(
    engine: Engine,
    session: requests.Session,
    currency: str,
    indicator: str,
    fetched_at: datetime,
) -> int:
    series = parse_series(fetch_series(session, indicator))
    if not series:
        logger.warning('%s: the source returned no values', currency)
        return 0

    rows = [
        {
            'currency': currency,
            'rate_date': rate_date,
            'clp_value': value,
            'source': SOURCE,
            'fetched_at': fetched_at,
        }
        for rate_date, value in series
    ]
    stmt = insert(exchange_rates)
    # RETURNING makes SQLAlchemy send all the rows in one statement; an upsert without it goes
    # one row per round trip.
    stmt = stmt.on_conflict_do_update(
        index_elements=['currency', 'rate_date'],
        set_={
            'clp_value': stmt.excluded.clp_value,
            'source': stmt.excluded.source,
            'fetched_at': stmt.excluded.fetched_at,
        },
    ).returning(exchange_rates.c.rate_date)
    with engine.begin() as conn:
        conn.execute(stmt, rows)
    logger.info('%s: %d rates stored, newest %s', currency, len(rows), max(d for d, _ in series))
    return len(rows)


def check_rates_fresh(
    engine: Engine,
    today: date | None = None,
    max_age_days: int = STALE_AFTER_DAYS,
) -> None:
    """Raise if the newest value of any currency is missing or older than `max_age_days`."""
    today = today or now_in_chile().date()
    with engine.connect() as conn:
        newest = dict(conn.execute(
            select(exchange_rates.c.currency, func.max(exchange_rates.c.rate_date))
            .group_by(exchange_rates.c.currency)
        ).all())

    problems = []
    for currency in INDICATORS:
        if currency not in newest:
            problems.append(f'no {currency} rate is stored')
        elif (today - newest[currency]).days > max_age_days:
            age = (today - newest[currency]).days
            problems.append(f'the newest {currency} rate is {age} days old ({newest[currency]})')
    if problems:
        raise RuntimeError('Exchange rates need attention: ' + '; '.join(problems))


if __name__ == '__main__':
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    engine = get_engine()
    create_missing_tables(engine)
    sync_exchange_rates(engine)
    check_rates_fresh(engine)

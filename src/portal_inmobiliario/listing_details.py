"""Visit each listing's own page to store what search results don't have.

That is its pictures (into Supabase Storage + property_pictures), its publication date and its
building fees ("gastos comunes").

    python -m portal_inmobiliario.listing_details                     the details step of the
                                                                      daily run, on its own
    python -m portal_inmobiliario.listing_details --common-expenses   by hand: only the fees, of
                                                                      the listings without one
"""
import argparse
import logging
import os
import time
from datetime import datetime

import requests
from curl_cffi.requests import Response as PortalResponse
from dotenv import load_dotenv
from sqlalchemy import Connection, Engine, func, select, update
from sqlalchemy.dialects.postgresql import insert

from portal_inmobiliario.database import get_engine, properties, property_pictures
from portal_inmobiliario.paths import ENV_FILE
from portal_inmobiliario.portal_client import PortalClient, PortalError, PortalGone
from portal_inmobiliario.scraper import (
    MOBILE_BROWSER, ListingPage, fetch_listing_page, picture_url,
)

logger = logging.getLogger(__name__)

# Pictures stored per listing, cover first. Raise it when there's more storage available:
# the next run will fetch the missing ones.
MAX_IMAGES = 1
BUCKET = 'property-pictures'
REQUEST_TIMEOUT = 30  # seconds, for Supabase Storage and for the picture server
# This many listings failing one after another is not bad luck: the portal is refusing its
# pages (or Supabase the uploads), and each further listing would only spend more attempts.
MAX_FAILURES_IN_A_ROW = 10


class SupabaseStorage:
    """Minimal client for the Supabase Storage REST API."""

    def __init__(self, session: requests.Session, bucket: str = BUCKET):
        load_dotenv(ENV_FILE)
        url, key = os.getenv('SUPABASE_URL'), os.getenv('SUPABASE_SECRET_KEY')
        if not url or not key:
            raise RuntimeError('SUPABASE_URL and SUPABASE_SECRET_KEY must be set (add them to .env).')
        self.base_url = f'{url.rstrip("/")}/storage/v1'
        self.headers = {'apikey': key, 'authorization': f'Bearer {key}'}
        self.session = session
        self.bucket = bucket

    def ensure_bucket(self) -> None:
        response = self.session.get(
            f'{self.base_url}/bucket/{self.bucket}', headers=self.headers, timeout=REQUEST_TIMEOUT
        )
        if response.ok:
            return
        response = self.session.post(
            f'{self.base_url}/bucket', headers=self.headers, timeout=REQUEST_TIMEOUT,
            json={'id': self.bucket, 'name': self.bucket, 'public': False},
        )
        response.raise_for_status()
        logger.info('Created private bucket %r', self.bucket)

    def upload(self, path: str, content: bytes, content_type: str) -> None:
        response = self.session.post(
            f'{self.base_url}/object/{self.bucket}/{path}',
            headers={**self.headers, 'content-type': content_type, 'x-upsert': 'true'},
            data=content,
            timeout=REQUEST_TIMEOUT,
        )
        response.raise_for_status()


def download_listing_details(engine: Engine, max_images: int = MAX_IMAGES) -> None:
    """Visit every active listing with fewer than `max_images` stored pictures.

    For each one, stores the missing pictures, the approximate publication date and the
    building fees.
    Each listing is committed on its own, so an interrupted run keeps its progress,
    and a failing listing is logged and skipped instead of stopping the run. Only
    MAX_FAILURES_IN_A_ROW of them one after another stop it.
    Listings with fewer pictures than `max_images` are re-visited on every run.
    """
    stored = (
        select(property_pictures.c.property_id, func.count().label('n'))
        .group_by(property_pictures.c.property_id)
        .subquery()
    )
    stored_count = func.coalesce(stored.c.n, 0)
    query = (
        select(properties.c.id, properties.c.url, stored_count)
        .outerjoin(stored, stored.c.property_id == properties.c.id)
        .where(properties.c.delisted_at.is_(None), stored_count < max_images)
        .order_by(properties.c.inserted_at.desc())
    )
    with engine.connect() as conn:
        pending = conn.execute(query).all()
    logger.info('%d listings to visit (max %d pictures each)', len(pending), max_images)

    # Two ways out: `portal` for the portal's pages, `session` for Supabase and the pictures.
    with requests.Session() as session, PortalClient(MOBILE_BROWSER) as portal:
        storage = SupabaseStorage(session)
        storage.ensure_bucket()
        pictures = failed = failed_in_a_row = 0
        for i, (property_id, url, already_stored) in enumerate(pending, start=1):
            try:
                time.sleep(1)  # be polite to the portal
                page = fetch_listing_page(portal, property_id, url)
                pictures += _save_listing_details(
                    engine, session, portal, storage, property_id, page, already_stored,
                    max_images,
                )
                failed_in_a_row = 0
            except (requests.RequestException, PortalError) as e:
                failed += 1
                failed_in_a_row += 1
                logger.warning('Skipping %s: %s', property_id, e)
                if failed_in_a_row == MAX_FAILURES_IN_A_ROW:
                    raise RuntimeError(
                        f'{failed_in_a_row} listings in a row failed, after {i - failed} that '
                        'worked; the portal may be blocking requests.'
                    ) from None
            if i % 50 == 0:
                logger.info('Visited %d/%d listings', i, len(pending))

    logger.info('Listing details done: %d pictures saved, %d listings failed', pictures, failed)
    if pending and failed == len(pending):
        raise RuntimeError('Every listing failed; the portal may be blocking requests.')


def _save_listing_details(
    engine: Engine,
    session: requests.Session,
    portal: PortalClient,
    storage: SupabaseStorage,
    property_id: str,
    page: ListingPage,
    already_stored: int,
    max_images: int,
) -> int:
    if page.common_expenses_clp is not None:
        # Before the pictures and on its own: a picture that fails must not cost the fee.
        with engine.begin() as conn:
            _save_common_expenses(conn, property_id, page.common_expenses_clp)

    rows = []
    for position, picture_id in enumerate(page.picture_ids[:max_images]):
        if position < already_stored:
            continue
        content, content_type = _download_picture(session, portal, picture_id)
        path = f'{property_id}/{position:02d}.webp'
        storage.upload(path, content, content_type)
        rows.append({
            'property_id': property_id,
            'position': position,
            'source_id': picture_id,
            'storage_path': path,
            'content_type': content_type,
            'size_bytes': len(content),
            'downloaded_at': datetime.now(),
        })

    with engine.begin() as conn:
        if rows:
            conn.execute(insert(property_pictures).on_conflict_do_nothing(), rows)
        if page.published_date:
            # Write once: the page gives a relative date ("hace 3 meses"), so re-reading it on a
            # later visit would move an already stored date forward.
            conn.execute(
                update(properties)
                .where(
                    properties.c.id == property_id,
                    properties.c.published_date_approx.is_(None),
                )
                .values(published_date_approx=page.published_date)
            )
    return len(rows)


def _save_common_expenses(conn: Connection, property_id: str, common_expenses_clp: int) -> None:
    """Store the building fees a listing's page states.

    Not write-once like the publication date: the fee is an absolute figure, so every visit
    stores what the page states now. The callers leave the stored one alone when the page
    states none.
    """
    conn.execute(
        update(properties)
        .where(properties.c.id == property_id)
        .values(common_expenses_clp=common_expenses_clp)
    )


def refresh_common_expenses(engine: Engine) -> int:
    """Visit every active listing without stored building fees; return how many it stored.

    For the listings visited before the fees were read, and now and then for another look at
    the ones whose page stated none. It reads the page as the details step does (same browser,
    attempts and pause) and takes no pictures. Each fee is committed on its own, so the run can
    be interrupted and started again: it goes on with the listings still without one.
    A listing the portal no longer has (404 or 410) is counted and skipped; any other failure
    is logged and skipped, and MAX_FAILURES_IN_A_ROW of them one after another stop the run.
    Run by hand (see the top of this file), never by the daily sync.
    """
    query = (
        select(properties.c.id, properties.c.url)
        .where(properties.c.delisted_at.is_(None), properties.c.common_expenses_clp.is_(None))
        .order_by(properties.c.inserted_at.desc())
    )
    with engine.connect() as conn:
        pending = conn.execute(query).all()
    logger.info('%d active listings without building fees to visit', len(pending))

    stored = not_stated = gone = failed = failed_in_a_row = 0
    with PortalClient(MOBILE_BROWSER) as portal:
        for i, (property_id, url) in enumerate(pending, start=1):
            time.sleep(1)  # be polite to the portal
            try:
                page = fetch_listing_page(portal, property_id, url)
            except PortalGone:
                # Taken down since the last sync, which will mark it as delisted. It is an
                # answer of the portal all the same, so it ends a run of failures.
                gone += 1
                failed_in_a_row = 0
            except PortalError as e:
                failed += 1
                failed_in_a_row += 1
                logger.warning('Skipping %s: %s', property_id, e)
                if failed_in_a_row == MAX_FAILURES_IN_A_ROW:
                    raise RuntimeError(
                        f'{failed_in_a_row} listings in a row failed, after {i - failed} that '
                        'were answered; the portal may be blocking requests.'
                    ) from None
            else:
                failed_in_a_row = 0
                if page.common_expenses_clp is None:
                    not_stated += 1
                else:
                    with engine.begin() as conn:
                        _save_common_expenses(conn, property_id, page.common_expenses_clp)
                    stored += 1
            if i % 100 == 0:
                logger.info('Visited %d/%d listings, %d fees stored', i, len(pending), stored)

    logger.info(
        'Building fees done: %d stored, %d pages state none, %d listings no longer on the '
        'portal, %d failed',
        stored, not_stated, gone, failed,
    )
    return stored


def _download_picture(
    session: requests.Session, portal: PortalClient, picture_id: str
) -> tuple[bytes, str]:
    """A picture's bytes and its content type.

    Pictures are public files on their own server, so they are asked for directly, which
    spends none of the proxy's data. Only if that fails do they go the portal's way.
    """
    url = picture_url(picture_id)
    try:
        response = session.get(url, timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
        return _read_picture(response)
    except (requests.RequestException, ValueError) as e:
        logger.info('Picture %s did not come directly (%s); asking like a page', picture_id, e)
        return portal.get(url, _read_picture)


def _read_picture(response: requests.Response | PortalResponse) -> tuple[bytes, str]:
    """The picture in an answer, from either HTTP library; ValueError when it is not one."""
    content_type = response.headers.get('content-type', '')
    if not content_type.startswith('image/'):
        raise ValueError(f'not a picture but {content_type!r}')
    return response.content, content_type


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        '--common-expenses', action='store_true',
        help='only read the building fees of the active listings that have none stored',
    )
    args = parser.parse_args()

    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    if args.common_expenses:
        refresh_common_expenses(get_engine())
    else:
        download_listing_details(get_engine())

"""Visit each listing's own page to store what search results don't have:
its pictures (into Supabase Storage + property_pictures) and its publication date.
"""
import logging
import os
import time
from datetime import datetime

import requests
from dotenv import load_dotenv
from sqlalchemy import Engine, func, select, update
from sqlalchemy.dialects.postgresql import insert

from portal_inmobiliario.database import get_engine, properties, property_pictures
from portal_inmobiliario.paths import ENV_FILE
from portal_inmobiliario.scraper import (
    REQUEST_TIMEOUT, ListingPage, fetch_listing_page, picture_url,
)

logger = logging.getLogger(__name__)

# Pictures stored per listing, cover first. Raise it when there's more storage available:
# the next run will fetch the missing ones.
MAX_IMAGES = 1
BUCKET = 'property-pictures'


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

    For each one, stores the missing pictures and the approximate publication date.
    Each listing is committed on its own, so an interrupted run keeps its progress,
    and a failing listing is logged and skipped instead of stopping the run.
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

    with requests.Session() as session:
        storage = SupabaseStorage(session)
        storage.ensure_bucket()
        pictures = failed = 0
        for i, (property_id, url, already_stored) in enumerate(pending, start=1):
            try:
                time.sleep(1)  # be polite to the portal
                page = fetch_listing_page(session, url)
                pictures += _save_listing_details(
                    engine, session, storage, property_id, page, already_stored, max_images
                )
            except requests.RequestException as e:
                failed += 1
                logger.warning('Skipping %s: %s', property_id, e)
            if i % 50 == 0:
                logger.info('Visited %d/%d listings', i, len(pending))

    logger.info('Listing details done: %d pictures saved, %d listings failed', pictures, failed)
    if pending and failed == len(pending):
        raise RuntimeError('Every listing failed; the portal may be blocking requests.')


def _save_listing_details(
    engine: Engine,
    session: requests.Session,
    storage: SupabaseStorage,
    property_id: str,
    page: ListingPage,
    already_stored: int,
    max_images: int,
) -> int:
    rows = []
    for position, picture_id in enumerate(page.picture_ids[:max_images]):
        if position < already_stored:
            continue
        response = session.get(picture_url(picture_id), timeout=REQUEST_TIMEOUT)
        response.raise_for_status()
        content_type = response.headers.get('content-type', 'image/webp')
        path = f'{property_id}/{position:02d}.webp'
        storage.upload(path, response.content, content_type)
        rows.append({
            'property_id': property_id,
            'position': position,
            'source_id': picture_id,
            'storage_path': path,
            'content_type': content_type,
            'size_bytes': len(response.content),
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


if __name__ == '__main__':
    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    download_listing_details(get_engine())

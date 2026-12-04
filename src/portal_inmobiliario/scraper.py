"""Fetch rental listings from Portal Inmobiliario and turn them into clean rows."""
import html
import logging
import re
import time
from dataclasses import dataclass
from datetime import date, timedelta
from hashlib import sha256

import numpy as np
import pandas as pd
import requests

logger = logging.getLogger(__name__)

API_URL = 'https://www.portalinmobiliario.com/api/arriendo/departamento/'
PAGE_SIZE = 100
# The API returns 404 past offset ~2100, so larger searches are split by area.
MAX_RESULTS_PER_SEARCH = 2000
REQUEST_TIMEOUT = 30
FURNISHED_FILTER = '_FURNISHED_242085'
MOBILE_USER_AGENT = (
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 '
    '(KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
)
# The listing's own gallery, as embedded JSON: "pictures":[{"id":"776757-MLC81360217425_122024",...
# Matching every picture id in the page instead would also pick up the logo some projects show
# over the gallery (it comes first in the page) and the pictures of other listings.
GALLERY_PATTERN = re.compile(r'"pictures":\[(.*?)\]', re.DOTALL)
GALLERY_ID_PATTERN = re.compile(r'"id":"(\d{5,7}-MLC\d+_\d{6})"')
PUBLISHED_PATTERN = re.compile(
    r'Publicado (?:(hoy|ayer|esta semana)'
    r'|hace (\d+|una?) (horas?|d[ií]as?|semanas?|mes(?:es)?|a[ñn]os?))'
)
DAYS_PER_UNIT = {  # keyed by the unit's first 3 letters
    'hor': 0, 'día': 1, 'dia': 1, 'sem': 7, 'mes': 30, 'año': 365, 'ano': 365,
}
HEADERS = {
    'accept': 'application/json, text/plain, */*',
    'user-agent': (
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
        '(KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
    ),
}

# Columns that define a listing's content, and therefore its hash.
CONTENT_COLUMNS = [
    'id', 'title', 'price', 'currency', 'url', 'lat', 'lon',
    'bedrooms', 'bathrooms', 'useful_area_m2', 'total_area_m2', 'attributes', 'furnished',
]

# Matches "70", "13.994" (dot as thousands separator) and "70,5" (comma as decimal).
NUMBER_PATTERN = re.compile(r'(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?')


Range = tuple[float, float]

# The rectangle the daily run searches (north-east Santiago). scripts/fetch_data.py saves it with
# each run, and the web app draws the latest one on its map.
SEARCH_LAT_RANGE: Range = (-33.4309416, -33.3622813)
SEARCH_LON_RANGE: Range = (-70.6045435, -70.4960356)


def fetch_listings(
    min_price: int = 0,
    max_price: int = 0,
    min_bedrooms: int = 1,
    max_bedrooms: int | str = '*',
    furnished_only: bool = False,
    lat_range: Range = SEARCH_LAT_RANGE,
    lon_range: Range = SEARCH_LON_RANGE,
) -> pd.DataFrame:
    """Download every listing matching the filters, with a boolean `furnished` column.

    Listing cards don't say whether the apartment is furnished, so unless
    `furnished_only` is set, a second search with the portal's furnished filter
    is used to flag them.
    """
    filters = (
        f'_DisplayType_M_PriceRange_{min_price}CLP-{max_price}CLP'
        f'_BEDROOMS_{min_bedrooms}-{max_bedrooms}'
    )
    with requests.Session() as session:
        session.headers.update(HEADERS)
        if furnished_only:
            listings = _search(session, filters + FURNISHED_FILTER, lat_range, lon_range)
            listings['furnished'] = True
        else:
            listings = _search(session, filters, lat_range, lon_range)
            furnished = _search(session, filters + FURNISHED_FILTER, lat_range, lon_range)
            listings['furnished'] = _ids(listings).isin(_ids(furnished))

    logger.info('Fetched %d listings (%d furnished)', len(listings), listings['furnished'].sum())
    return listings


def _search(session: requests.Session, filters: str, lat_range: Range, lon_range: Range) -> pd.DataFrame:
    """Fetch every result of a search, splitting the area in half while it's too large."""
    results = []
    pending = [(lat_range, lon_range)]
    while pending:
        lat, lon = pending.pop()
        area_filters = f'{filters}_item*location_lat:{lat[0]}*{lat[1]},lon:{lon[0]}*{lon[1]}'

        data = _get_page(session, area_filters, start=1)
        total = data['melidata_track']['event_data']['total']
        if total > MAX_RESULTS_PER_SEARCH:
            logger.info('%d results in area, splitting it', total)
            pending += _split(lat, lon)
            continue

        results += _cards(data)
        for start in range(1 + PAGE_SIZE, total + 1, PAGE_SIZE):
            results += _cards(_get_page(session, area_filters, start))
        logger.info('Fetched %d listings so far', len(results))

    if not results:
        return pd.DataFrame(columns=['metadata', 'components'])
    df = pd.DataFrame(results)
    # Listings on the border between two areas can show up twice.
    return df[~_ids(df).duplicated()].reset_index(drop=True)


def _get_page(session: requests.Session, filters: str, start: int) -> dict:
    page = '' if start == 1 else f'_Desde_{start}'
    time.sleep(1)  # be polite to the API
    response = session.get(API_URL + page + filters, timeout=REQUEST_TIMEOUT)
    response.raise_for_status()
    try:
        return response.json()
    except requests.JSONDecodeError:
        # A success status without JSON is not a search result: report what came back instead.
        raise RuntimeError(
            f'The portal answered HTTP {response.status_code} without search results: '
            f'content type {response.headers.get("content-type")!r}, '
            f'firewall action {response.headers.get("x-amzn-waf-action")!r}, '
            f'{len(response.content)} bytes, starting with {response.text[:200]!r}'
        ) from None


def _cards(data: dict) -> list[dict]:
    return [item['polycard'] for item in data['results'] if 'polycard' in item]


def _ids(df: pd.DataFrame) -> pd.Series:
    return df['metadata'].str['id']


def _split(lat: Range, lon: Range) -> list[tuple[Range, Range]]:
    """Split an area in two along its longer side."""
    if lat[1] - lat[0] >= lon[1] - lon[0]:
        mid = (lat[0] + lat[1]) / 2
        return [((lat[0], mid), lon), ((mid, lat[1]), lon)]
    mid = (lon[0] + lon[1]) / 2
    return [(lat, (lon[0], mid)), (lat, (mid, lon[1]))]


def clean_listings(raw: pd.DataFrame) -> pd.DataFrame:
    """Flatten the API payload into one row per listing, plus a content hash."""
    df = pd.DataFrame(index=raw.index)

    metadata = raw['metadata']
    df['id'] = metadata.str['id']
    df['furnished'] = raw['furnished'].astype(bool)
    df['url'] = 'https://' + metadata.str['url']
    df['lat'] = metadata.str['latitude'].astype('float64')
    df['lon'] = metadata.str['longitude'].astype('float64')

    components = pd.json_normalize(
        [{c['type']: c.get(c['type']) for c in row} for row in raw['components']]
    ).set_index(raw.index)
    # The portal sends some titles with HTML entities ("3d &#43; servicio" for "3d + servicio").
    df['title'] = components['title.text'].map(html.unescape, na_action='ignore')
    df['price'] = components['price.current_price.value'].astype('float64')
    df['currency'] = components['price.current_price.currency']
    df['attributes'] = components['attributes_list.texts'].map(
        lambda x: list(x) if isinstance(x, (list, np.ndarray)) else []
    )

    parsed = pd.DataFrame(df['attributes'].map(parse_attributes).tolist(), index=df.index)
    df = df.join(parsed)
    df['bedrooms'] = df['bedrooms'].astype('Int64')
    df['bathrooms'] = df['bathrooms'].astype('Int64')
    df['useful_area_m2'] = df['useful_area_m2'].astype('float64')
    df['total_area_m2'] = df['total_area_m2'].astype('float64')

    # Postgres may return floats with fewer digits than the API sends
    # (-33.4132690429688 vs -33.41326904296875); rounding keeps the hash stable.
    df[['lat', 'lon']] = df[['lat', 'lon']].round(6)
    df[['price', 'useful_area_m2', 'total_area_m2']] = (
        df[['price', 'useful_area_m2', 'total_area_m2']].round(2)
    )

    df = df[CONTENT_COLUMNS].drop_duplicates('id', keep='last')
    df['hash'] = df.apply(lambda row: _hash('|'.join(map(str, row))), axis=1)
    return df


def parse_attributes(attributes: list[str]) -> dict:
    """Classify attributes by what they say, not by their position.

    ['2 dormitorios', '2 baños', '70 m² útiles'] ->
        {'bedrooms': 2, 'bathrooms': 2, 'useful_area_m2': 70.0, 'total_area_m2': None}

    Unrecognized attributes are kept only in the raw `attributes` column.
    For ranges ("1 a 2 dormitorios") the first number is used.
    """
    parsed = {'bedrooms': None, 'bathrooms': None, 'useful_area_m2': None, 'total_area_m2': None}
    for attribute in attributes:
        text = attribute.lower()
        if 'monoambiente' in text:
            parsed['bedrooms'] = 0
            continue

        match = NUMBER_PATTERN.search(text)
        if not match:
            continue
        value = _to_number(match)

        if 'dormitorio' in text:
            parsed['bedrooms'] = int(value)
        elif 'baño' in text:
            parsed['bathrooms'] = int(value)
        elif 'm²' in text or 'm2' in text:
            key = 'total_area_m2' if 'total' in text else 'useful_area_m2'
            parsed[key] = value
    return parsed


@dataclass
class ListingPage:
    picture_ids: list[str]          # gallery order, cover first
    published_date: date | None     # approximate; None if the page doesn't show it


def fetch_listing_page(session: requests.Session, listing_url: str) -> ListingPage:
    """Read the details that only a listing's own page has.

    Uses the mobile page: the desktop one only embeds the first 5 pictures.
    """
    response = session.get(
        listing_url,
        headers={'user-agent': MOBILE_USER_AGENT, 'accept': 'text/html'},
        timeout=REQUEST_TIMEOUT,
    )
    response.raise_for_status()
    return ListingPage(
        picture_ids=parse_picture_ids(response.text),
        published_date=parse_published_date(response.text, date.today()),
    )


def parse_picture_ids(page: str) -> list[str]:
    """The ids of the listing's gallery pictures, cover first; empty if the page has no gallery."""
    match = GALLERY_PATTERN.search(page)
    if match is None:
        return []
    return list(dict.fromkeys(GALLERY_ID_PATTERN.findall(match.group(1))))


def parse_published_date(page: str, today: date) -> date | None:
    """Turn "Publicado hace 3 meses" (and similar) into an approximate date.

    Months count as 30 days and years as 365; "esta semana" is taken as 3 days ago.
    """
    match = PUBLISHED_PATTERN.search(page)
    if not match:
        return None
    phrase, amount, unit = match.groups()
    if phrase:
        days_ago = {'hoy': 0, 'ayer': 1, 'esta semana': 3}[phrase]
    else:
        n = 1 if amount in ('un', 'una') else int(amount)
        days_ago = n * DAYS_PER_UNIT[unit[:3]]
    return today - timedelta(days=days_ago)


def picture_url(picture_id: str) -> str:
    return f'https://http2.mlstatic.com/D_NQ_NP_2X_{picture_id}-F.webp'


def _to_number(match: re.Match) -> float:
    integer, decimal = match.groups()
    return float(integer.replace('.', '') + (f'.{decimal}' if decimal else ''))


def _hash(content: str) -> str:
    return sha256(content.encode()).hexdigest()

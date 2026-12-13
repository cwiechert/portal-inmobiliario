"""Fetch rental listings from Portal Inmobiliario and turn them into clean rows."""
import html
import json
import logging
import re
import time
from dataclasses import dataclass
from datetime import date, timedelta
from hashlib import sha256

import numpy as np
import pandas as pd
from curl_cffi.requests import Response

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.portal_client import PortalClient, PortalError

logger = logging.getLogger(__name__)

API_URL = 'https://www.portalinmobiliario.com/api/arriendo/departamento/'
PAGE_SIZE = 100
# The API returns 404 past offset ~2100, so larger searches are split by area.
MAX_RESULTS_PER_SEARCH = 2000
# A search page that cannot be read stops the whole run: going on without it would mark its
# listings as delisted. So it gets more attempts than the default.
SEARCH_ATTEMPTS = 12
FURNISHED_FILTER = '_FURNISHED_242085'
# In degrees, about a metre: an area this small that still has too many results is not
# split again (the portal is not applying the area, and halving it would never end).
MIN_AREA_SIDE = 1e-5
SEARCH_HEADERS = {
    'accept': 'application/json, text/plain, */*',
    'referer': (
        'https://www.portalinmobiliario.com/arriendo/departamento/vitacura-metropolitana/'
        '_DisplayType_M'
    ),
}
# The browser to imitate for a listing's page: the portal sends a phone the whole gallery, and
# a desktop browser only its first pictures.
MOBILE_BROWSER = 'safari_ios'
# The listing's own gallery, as embedded JSON: "pictures":[{"id":"776757-MLC81360217425_122024",...
# Matching every picture id in the page instead would also pick up the logo some projects show
# over the gallery (it comes first in the page) and the pictures of other listings.
GALLERY_START = re.compile(r'"pictures":(?=\[)')
# The letters after the dash are not always the portal's own "MLC" (one cover in 640 is "MLA"),
# and a gallery read without such a picture would be stored short: a read page is not asked
# again.
PICTURE_ID_PATTERN = re.compile(r'\d{5,7}-ML[A-Z]\d+_\d{6}')
# A specification, as embedded JSON: {"id":"Superficie total","text":"425 m²"}.
SPEC_PATTERN = re.compile(r'\{"id":"([^"{}]{2,40})","text":"([^"{}]{0,60})"\}')
# A guard against a page that is not what it should be, far above what one states: 44 and 45 on
# the two apartments for rent that were counted, 4 on a project's page. What a read page
# stated after them would be lost, since it is not asked again.
MAX_SPECS = 100
# What a jsonb value does not take: the character 0 and half a surrogate pair. JSON can write
# both, and one of them among a page's specs would have the database refuse its whole row.
REFUSED_BY_JSONB = re.compile(r'[\x00\ud800-\udfff]')
PUBLISHED_PATTERN = re.compile(
    r'Publicado (?:(hoy|ayer|esta semana)'
    r'|hace (\d+|una?) (horas?|d[ií]as?|semanas?|mes(?:es)?|a[ñn]os?))'
)
DAYS_PER_UNIT = {  # keyed by the unit's first 3 letters
    'hor': 0, 'día': 1, 'dia': 1, 'sem': 7, 'mes': 30, 'año': 365, 'ano': 365,
}
# The building fees ("gastos comunes") in the page's embedded JSON. Most pages state them twice:
# as a specification, {"id":"Gastos comunes","text":"350.000 CLP"}, and as the line under the
# price, "maintenance_fee_vis":{...,"label":{"text":"Gastos comunes desde $ 350.000",... Of 80
# pages, 71 had both, 8 only the line and 1 neither. The seller's description talks about them
# too, in its own words ("gastos comunes aprox. $250.000"): that is not read.
FEE_SPECIFICATION_PATTERN = re.compile(r'\{"id":"Gastos comunes","text":"([^"]*)"\}')
FEE_LABEL_PATTERN = re.compile(
    r'"maintenance_fee_vis":\{"id":"maintenance_fee_vis","type":"label_component",'
    r'"state":"VISIBLE","label":\{"text":"([^"]*)"'
)
# What each of the two says for a fee in pesos, with dots between the thousands. The space
# after the "$" is a no-break one (U+00A0), which \s matches too.
PESOS = r'(\d{1,3}(?:\.\d{3})+|\d+)'
FEE_SPECIFICATION_TEXT = re.compile(PESOS + ' CLP')
FEE_LABEL_TEXT = re.compile(r'Gastos comunes desde \$\s?' + PESOS)
# The largest number an integer column of Postgres holds (property_data.common_expenses_clp).
MAX_INTEGER = 2**31 - 1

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
    with PortalClient() as portal:
        if furnished_only:
            listings = _search(portal, filters + FURNISHED_FILTER, lat_range, lon_range)
            listings['furnished'] = True
        else:
            listings = _search(portal, filters, lat_range, lon_range)
            furnished = _search(portal, filters + FURNISHED_FILTER, lat_range, lon_range)
            listings['furnished'] = _ids(listings).isin(_ids(furnished))

    logger.info('Fetched %d listings (%d furnished)', len(listings), listings['furnished'].sum())
    return listings


def _search(portal: PortalClient, filters: str, lat_range: Range, lon_range: Range) -> pd.DataFrame:
    """Fetch every result of a search, splitting the area in half while it's too large."""
    results = []
    pending = [(lat_range, lon_range)]
    while pending:
        lat, lon = pending.pop()
        area_filters = f'{filters}_item*location_lat:{lat[0]}*{lat[1]},lon:{lon[0]}*{lon[1]}'

        # The first page often declares fewer results than the later ones, which are right (it
        # said 1,922 where there were 2,008, and 194 where there were 206). So the largest
        # figure seen says how far to read, and whether the area has to be split after all;
        # and a full page is followed by the next whatever the figure, or 103 results declared
        # as 99 would end at 100. A page past the last result comes back empty, not as an error.
        cards, total, start = [], 1, 1
        while start <= total <= MAX_RESULTS_PER_SEARCH:
            data = _get_page(portal, area_filters, start)
            total = max(total, data['melidata_track']['event_data']['total'])
            if len(data['results']) >= PAGE_SIZE:
                total = max(total, min(start + PAGE_SIZE, MAX_RESULTS_PER_SEARCH))
            cards += _cards(data)
            start += PAGE_SIZE
        if total > MAX_RESULTS_PER_SEARCH:
            if max(abs(lat[1] - lat[0]), abs(lon[1] - lon[0])) < MIN_AREA_SIDE:
                raise RuntimeError(
                    f'{total} results in an area about a metre wide: '
                    'the portal is not applying the area of the search'
                )
            logger.info('%d results in area, splitting it', total)
            pending += _split(lat, lon)
            continue

        results += cards
        logger.info('Fetched %d listings so far', len(results))

    if not results:
        return pd.DataFrame(columns=['metadata', 'components'])
    df = pd.DataFrame(results)
    # Listings on the border between two areas can show up twice.
    return df[~_ids(df).duplicated()].reset_index(drop=True)


def _get_page(portal: PortalClient, filters: str, start: int) -> dict:
    page = '' if start == 1 else f'_Desde_{start}'
    time.sleep(1)  # be polite to the API
    return portal.get(
        API_URL + page + filters, _read_search, headers=SEARCH_HEADERS, attempts=SEARCH_ATTEMPTS
    )


def _read_search(response: Response) -> dict:
    """The search results in an answer of the API; ValueError when it holds something else."""
    try:
        data = response.json()
    except ValueError:
        raise ValueError('not JSON') from None
    if not isinstance(data, dict) or 'results' not in data:
        raise ValueError('JSON without search results')
    return data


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
    picture_ids: list[str]           # gallery order, cover first
    published_date: date | None      # approximate; None if the page doesn't show it
    common_expenses_clp: int | None  # monthly building fees in pesos; None if it states none
    specs: list[list[str]]           # [name, text] pairs in page order: ["Dormitorios", "3"]


def fetch_listing_page(portal: PortalClient, listing_id: str, listing_url: str) -> ListingPage:
    """Read the details that only a listing's own page has.

    `portal` must imitate a phone (MOBILE_BROWSER), to get the page with the whole gallery.
    """
    def read(response: Response) -> ListingPage:
        page = response.text
        # Its own page names the listing some ninety times as "MLC123", without the dash it
        # has in the address. An answer that does not is another page, also when it has a
        # gallery: the verification one, or the search that a listing that ended leads to.
        if listing_id not in page:
            raise ValueError('not the page of the listing')
        return ListingPage(
            picture_ids=parse_picture_ids(page),
            published_date=parse_published_date(page, now_in_chile().date()),
            common_expenses_clp=parse_common_expenses(page),
            specs=parse_specs(page),
        )

    if not listing_url:
        raise PortalError(f'{listing_id} has no address stored')
    # Straight to the host that the stored address redirects to: one request less.
    url = listing_url.replace('//portalinmobiliario.com/', '//www.portalinmobiliario.com/', 1)
    return portal.get(url, read)


def parse_picture_ids(page: str) -> list[str]:
    """The ids of the listing's gallery pictures, cover first; empty if the page has no gallery.

    The gallery is read as the JSON it is, because its pictures repeat the listing's title and
    some titles hold a "]". Raises ValueError when it cannot be read so.
    """
    start = GALLERY_START.search(page)
    if start is None:
        return []
    try:
        pictures, _ = json.JSONDecoder().raw_decode(page, start.end())
    except ValueError:
        raise ValueError('a gallery that is not JSON') from None
    ids = [str(picture.get('id')) for picture in pictures if isinstance(picture, dict)]
    return list(dict.fromkeys(filter(PICTURE_ID_PATTERN.fullmatch, ids)))


def parse_specs(page: str) -> list[list[str]]:
    """The specifications a listing's page states, as [name, text] pairs in page order.

    [['Superficie total', '425 m²'], ['Dormitorios', '4'], ['Amoblado', 'No'], ...]: areas,
    rooms, the yes and no of each amenity. A name the page states more than once is taken
    with its first text, and no more than MAX_SPECS names are kept. Empty if it states none.
    """
    specs: dict[str, str] = {}
    for match in SPEC_PATTERN.finditer(page):
        try:
            name, text = (json.loads(f'"{part}"') for part in match.groups())
        except ValueError:
            continue  # not two JSON strings, so not a pair of the page's data
        if REFUSED_BY_JSONB.search(name + text):
            continue
        specs.setdefault(name, text)
        if len(specs) == MAX_SPECS:
            break
    return [[name, text] for name, text in specs.items()]


def parse_published_date(page: str, today: date) -> date | None:
    """Turn "Publicado hace 3 meses" (and similar) into an approximate date.

    Months count as 30 days and years as 365; "esta semana" is taken as 3 days ago. None if
    the page states no date, or one that no calendar reaches.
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
    try:
        return today - timedelta(days=days_ago)
    except OverflowError:
        return None


def parse_common_expenses(page: str) -> int | None:
    """The monthly building fees ("gastos comunes") a listing's page states, in pesos.

    The specification says it when the page has one, and the line under the price otherwise.
    The figure is returned as stated, also when it cannot be right ("100 CLP"): the view
    listings_v decides which ones count. None when the page states none, when it states one
    in another currency, and when the figure does not fit the column.
    """
    stated = FEE_SPECIFICATION_PATTERN.search(page)
    if stated:
        amount = FEE_SPECIFICATION_TEXT.fullmatch(stated.group(1))
    else:
        stated = FEE_LABEL_PATTERN.search(page)
        amount = FEE_LABEL_TEXT.fullmatch(stated.group(1)) if stated else None
    if amount is None:
        return None
    pesos = int(amount.group(1).replace('.', ''))
    return pesos if pesos <= MAX_INTEGER else None


def picture_url(picture_id: str) -> str:
    return f'https://http2.mlstatic.com/D_NQ_NP_2X_{picture_id}-F.webp'


def _to_number(match: re.Match) -> float:
    integer, decimal = match.groups()
    return float(integer.replace('.', '') + (f'.{decimal}' if decimal else ''))


def _hash(content: str) -> str:
    return sha256(content.encode()).hexdigest()

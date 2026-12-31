"""Search the listings of Portal Inmobiliario, read their pages, and turn both into clean rows."""
import html
import json
import logging
import re
import time
from dataclasses import dataclass, field
from datetime import date, timedelta
from hashlib import sha256

import numpy as np
import pandas as pd
from curl_cffi.requests import Response

from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.kinds import Kind
from portal_inmobiliario.portal_client import PortalClient, PortalError

logger = logging.getLogger(__name__)

PAGE_SIZE = 100
# The API reaches the first 2,000 results of a search and answers 404 past them, so an area with
# more than this is split. The limit stays under the API's, so that no page touches it.
SPLIT_ABOVE = 1900
# A search page that cannot be read ends the search of its kind: going on without it would mark
# its listings as delisted. So it gets more attempts than the default.
SEARCH_ATTEMPTS = 12
# The requests a run may send for its searches, every attempt counted: about twice what the four
# kinds take.
MAX_SEARCH_REQUESTS = 500
FURNISHED_FILTER = '_FURNISHED_242085'
# How many listings a search may come short of the figures the portal declares, which move from
# one page to the next, and how many of its cards may lie outside the rectangle (one on its
# border, rounded): this many, or this share of them when that is more.
ALLOWED_SHORT = (5, 0.03)
ALLOWED_OUTSIDE = (5, 0.01)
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
# What it searches there, for every kind: from 900,000 pesos with no upper limit (the 0), and one
# bedroom or more.
SEARCH_FILTERS = '_DisplayType_M_PriceRange_900000CLP-0CLP_BEDROOMS_1-*'


class SearchLimitError(RuntimeError):
    """The searches of a run passed MAX_SEARCH_REQUESTS."""


@dataclass
class Found:
    """What the search of one kind gave."""
    # One row per listing that came as a card of its own, with the boolean `furnished` (None
    # for a sale: the portal's filter does not hold there).
    cards: pd.DataFrame
    # The listings that came only inside a group of results: they are published, and nothing
    # else is known of them, because a card in a group is not the one its listing has.
    wrapped_ids: set[str]
    declared: int  # the results the portal said there are
    pages: int     # the search pages read
    # An area that was split gave fewer listings than it declared, however few for the search.
    hole: bool = False

    @property
    def seen_ids(self) -> set[str]:
        return set(_ids(self.cards)) | self.wrapped_ids

    @property
    def short(self) -> bool:
        return self.hole or _is_short(len(self.seen_ids), self.declared)


@dataclass
class _Results:
    """The results of an area, or of several added up."""
    first: dict[str, dict] = field(default_factory=dict)  # the cards of a first page, by id
    cards: dict[str, dict] = field(default_factory=dict)  # those of the pages after it
    wrapped: set[str] = field(default_factory=set)
    declared: int = 0
    pages: int = 0
    hole: bool = False

    @property
    def ids(self) -> set[str]:
        return self.first.keys() | self.cards.keys() | self.wrapped

    @property
    def short(self) -> bool:
        return self.hole or _is_short(len(self.ids), self.declared)

    def add(self, area: '_Results') -> None:
        self.first |= area.first
        self.cards |= area.cards
        self.wrapped |= area.wrapped
        self.declared += area.declared
        self.pages += area.pages
        self.hole |= area.hole


def search_kind(
    portal: PortalClient, kind: Kind, filters: str, lat_range: Range, lon_range: Range,
    log_totals: bool = False,
) -> Found:
    """Download every listing of a kind that matches the filters.

    A card does not say whether its listing is furnished, so for a rent a second search, with
    the portal's furnished filter, tells which ones are. One that comes short or empty raises:
    its missing listings would be stored as unfurnished.
    """
    results = _search(portal, kind.api_url, filters, lat_range, lon_range, log_totals)
    furnished = None
    if kind.furnished_search:
        furnished = _search(
            portal, kind.api_url, filters + FURNISHED_FILTER, lat_range, lon_range, log_totals
        )
        if not furnished.ids or furnished.short:
            raise RuntimeError(
                f'The furnished search came short: {len(furnished.ids)} listings where the '
                f'portal declares {furnished.declared}'
            )

    # A card of a first page counts only where no other page gave its listing.
    plain = results.first | results.cards
    if not plain:
        raise RuntimeError('The search gave no listing')
    cards = pd.DataFrame(list(plain.values()), columns=['metadata', 'components', 'pictures'])
    cards['furnished'] = [listing_id in furnished.ids if furnished else None for listing_id in plain]
    return Found(
        cards=cards,
        wrapped_ids=results.wrapped - plain.keys(),
        declared=results.declared,
        pages=results.pages + (furnished.pages if furnished else 0),
        hole=results.hole,
    )


def _is_short(seen: int, declared: int) -> bool:
    return seen < declared - _allowed(ALLOWED_SHORT, declared)


def _allowed(allowance: tuple[int, float], total: int) -> float:
    least, share = allowance
    return max(least, share * total)


def _search(
    portal: PortalClient, api_url: str, filters: str, lat: Range, lon: Range, log_totals: bool,
) -> _Results:
    """Read every result of an area, in two halves when it holds too many.

    An area that comes short is read once more, and what both readings gave is taken together:
    the portal may order the results anew between two pages (seen after an attempt that failed,
    whose next one is another connection), which repeats some and leaves others out.
    """
    address = f'{filters}_item*location_lat:{lat[0]}*{lat[1]},lon:{lon[0]}*{lon[1]}'
    area, whole = _read_area(portal, api_url, address, log_totals)
    if whole and _is_short(len(area.ids), area.declared):
        logger.warning(
            'An area of %d gave %d, reading it again', area.declared, len(area.ids)
        )
        again, whole = _read_area(portal, api_url, address, log_totals)
        declared = max(area.declared, again.declared)  # the same area twice, not two areas
        area.add(again)
        area.declared = declared
    if whole:
        logger.info(
            'Area lat %.6f to %.6f, lon %.6f to %.6f: %d declared, %d listings; only on its '
            'first page: %d plain, %d wrapped',
            *lat, *lon, area.declared, len(area.ids), len(area.first.keys() - area.cards.keys()),
            len(area.wrapped - area.first.keys() - area.cards.keys()),
        )
        return area
    if max(abs(lat[1] - lat[0]), abs(lon[1] - lon[0])) < MIN_AREA_SIDE:
        raise RuntimeError(
            f'{area.declared} results in an area about a metre wide: '
            'the portal is not applying the area of the search'
        )
    logger.info('%d results in the area, splitting it', area.declared)
    found = _Results(pages=area.pages)
    for half_lat, half_lon in _split(lat, lon):
        found.add(_search(portal, api_url, filters, half_lat, half_lon, log_totals))
    # A half that wrongly answers with no result takes as much from what the halves declare as
    # from what they give, and only the figure of their area tells. It is judged here, at each
    # split: a small area could be lost within what the whole search may miss.
    found.declared = max(found.declared, area.declared)
    if _is_short(len(found.ids), area.declared):
        logger.warning('The halves of an area of %d gave %d', area.declared, len(found.ids))
        found.hole = True
    return found


def _read_area(
    portal: PortalClient, api_url: str, filters: str, log_totals: bool
) -> tuple[_Results, bool]:
    """The results of one area, and whether it was read whole; False when it holds too many.

    The first page, the one without a start, puts some results inside groups and leaves others
    out, so the area is read again from its second result on: those pages hold every result as
    a card of its own. Only the first result of the area is on no page with a start.

    The figure a page declares moves from one page to the next (1,907 and 2,009 in one run). So
    the largest one seen says how far to read and whether the area has to be split, and a full
    page is followed by the next whatever the figure. A page past the last result comes back
    empty, not as an error.
    """
    area = _Results()
    start = None
    while True:
        data = _get_page(portal, api_url, filters, start)
        area.pages += 1
        total = _total(data)
        area.declared = max(area.declared, total)
        cards, wrapped = _cards(data)
        area.wrapped |= wrapped
        if start is None:
            area.first = cards
        else:
            area.cards |= cards
        if log_totals:
            logger.info(
                'From result %d: %d declared, %d plain, %d wrapped', start or 1, total,
                len(cards), len(wrapped),
            )

        start = 2 if start is None else start + PAGE_SIZE
        full = len(data['results']) >= PAGE_SIZE
        if area.declared > SPLIT_ABOVE or (full and start > SPLIT_ABOVE):
            return area, False
        if start > area.declared and not full:
            return area, True


def _get_page(portal: PortalClient, api_url: str, filters: str, start: int | None) -> dict:
    page = '' if start is None else f'_Desde_{start}'
    # Before the request, not after it: an address that fails raises an error of its own.
    if portal.attempts >= MAX_SEARCH_REQUESTS:
        raise SearchLimitError(
            f'{portal.attempts} requests for the searches of this run, of the '
            f'{MAX_SEARCH_REQUESTS} allowed'
        )
    time.sleep(1)  # be polite to the API
    return portal.get(
        api_url + page + filters, lambda response: _read_search(response, start),
        headers=SEARCH_HEADERS, attempts=SEARCH_ATTEMPTS,
    )


def _read_search(response: Response, start: int | None) -> dict:
    """The search results in an answer of the API; ValueError when it holds something else.

    Also when it holds fewer results than its own total leaves from `start` on: listings would
    be missing from the search, and few enough to pass for the ones it may miss. A first page
    (no start) does leave results out.
    """
    try:
        data = response.json()
    except ValueError:
        raise ValueError('not JSON') from None
    if not isinstance(data, dict) or 'results' not in data:
        raise ValueError('JSON without search results')
    try:
        total = _total(data)
    except (KeyError, TypeError):
        raise ValueError('search results without their total') from None
    if start is not None:
        expected = min(PAGE_SIZE, total - start + 1)
        if len(data['results']) < expected - _allowed(ALLOWED_SHORT, total):
            raise ValueError(f'{len(data["results"])} results of the {expected} due')
    return data


def _total(data: dict) -> int:
    """How many results a search page says its search has."""
    return data['melidata_track']['event_data']['total']


def _cards(data: dict) -> tuple[dict[str, dict], set[str]]:
    """The cards of a search page by listing id, and the ids of those inside a group of results.

    A card in a group differs from the one its listing has by itself, in the title and the
    address among others: its listing is published, and that is all it says.
    """
    plain, wrapped = {}, set()
    for result in data['results']:
        if 'polycard' in result:
            plain[result['polycard']['metadata']['id']] = result['polycard']
        for inner in result.get('items') or []:
            if 'polycard' in inner:
                wrapped.add(inner['polycard']['metadata']['id'])
    return plain, wrapped


def _ids(df: pd.DataFrame) -> pd.Series:
    return df['metadata'].str['id']


def _split(lat: Range, lon: Range) -> list[tuple[Range, Range]]:
    """Split an area in two along its longer side."""
    if lat[1] - lat[0] >= lon[1] - lon[0]:
        mid = (lat[0] + lat[1]) / 2
        return [((lat[0], mid), lon), ((mid, lat[1]), lon)]
    mid = (lon[0] + lon[1]) / 2
    return [(lat, (lon[0], mid)), (lat, (mid, lon[1]))]


def clean_listings(raw: pd.DataFrame, kind: Kind) -> pd.DataFrame:
    """Flatten the cards of a search into one row per listing, plus a content hash.

    The kind and the cover come after the hash: neither is content.
    """
    df = pd.DataFrame(index=raw.index)

    metadata = raw['metadata']
    df['id'] = metadata.str['id']
    # None for a sale: as a bool it would say that none is furnished.
    df['furnished'] = raw['furnished'].astype(bool if kind.furnished_search else object)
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
    df['operation'] = kind.operation
    df['property_type'] = kind.property_type
    df['cover_id'] = raw['pictures'].map(_cover_id)
    return df


def _cover_id(pictures: object) -> str | None:
    """The id of a card's first picture; None when it has none the app could ask for."""
    try:
        picture_id = str(pictures['pictures'][0]['id'])
    except (TypeError, KeyError, IndexError):
        return None
    return picture_id if PICTURE_ID_PATTERN.fullmatch(picture_id) else None


def check_rectangle(listings: pd.DataFrame, lat_range: Range, lon_range: Range) -> None:
    """Raise when too many listings lie outside the searched area: the portal did not apply it."""
    inside = listings['lat'].between(*lat_range) & listings['lon'].between(*lon_range)
    outside = int((~inside).sum())
    if outside > _allowed(ALLOWED_OUTSIDE, len(listings)):
        raise RuntimeError(f'{outside} of {len(listings)} listings lie outside the searched area')


def parse_attributes(attributes: list[str]) -> dict:
    """Classify attributes by what they say, not by their position.

    ['2 dormitorios', '2 baños', '70 m² útiles'] ->
        {'bedrooms': 2, 'bathrooms': 2, 'useful_area_m2': 70.0, 'total_area_m2': None}

    Unrecognized attributes are kept only in the raw `attributes` column.
    For ranges ("1 a 2 dormitorios") the first number is used, and a studio has no bedroom
    ("Estudio a 2 dormitorios", on the card of a project).
    """
    parsed = {'bedrooms': None, 'bathrooms': None, 'useful_area_m2': None, 'total_area_m2': None}
    for attribute in attributes:
        text = attribute.lower()
        if 'monoambiente' in text or text.startswith('estudio'):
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
    all_listings_v decides which ones count. None when the page states none, when it states one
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


def _to_number(match: re.Match) -> float:
    integer, decimal = match.groups()
    return float(integer.replace('.', '') + (f'.{decimal}' if decimal else ''))


def _hash(content: str) -> str:
    return sha256(content.encode()).hexdigest()

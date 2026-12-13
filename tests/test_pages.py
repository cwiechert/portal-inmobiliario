"""The pages of the listings: what one gives (scraper.py), the reader that stores it
(listing_details.py), and what its command runs with: the route of its requests
(portal_client.py) and a PC that stays awake (awake.py). Checked without a database and
without a network.

    python -m unittest discover -s tests
"""
import contextlib
import io
import logging
import os
import re
import socket
import unittest
from datetime import date, datetime, timedelta
from types import SimpleNamespace
from unittest import mock

from sqlalchemy.dialects import postgresql

from portal_inmobiliario import awake, listing_details, portal_client
from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import (
    exchange_rates, listing_kinds, properties, property_pages,
)
from portal_inmobiliario.kinds import KINDS, Kind
from portal_inmobiliario.listing_details import read_listing_pages
from portal_inmobiliario.portal_client import PortalClient, PortalError, PortalGone
from portal_inmobiliario.scraper import (
    MAX_SPECS, PICTURE_ID_PATTERN, ListingPage, fetch_listing_page, parse_picture_ids,
    parse_published_date, parse_specs,
)

RENT_APARTMENT, RENT_HOUSE = KINDS[0], KINDS[1]
AT = datetime(2026, 12, 7, 15, 0)
# What the client says of a verification page, of a status and of a listing taken down.
VERIFICATION = PortalError(
    'No usable answer from https://www.portalinmobiliario.com/MLC-1 in 5 attempts; last: not the '
    "page of the listing: HTTP 200 from https://www.portalinmobiliario.com/MLC-1, content type 'te"
)
FORBIDDEN = PortalError(
    'No usable answer from https://www.portalinmobiliario.com/MLC-1 in 5 attempts; last: not a '
    "200: HTTP 403 from https://www.portalinmobiliario.com/MLC-1, content type 'text/html'"
)
GONE = PortalGone('HTTP 404 from https://www.portalinmobiliario.com/MLC-1')
# The table each name of a statement stands for.
TABLES = {
    'p': properties, 'g': property_pages, 'k': listing_kinds, 'property_data': properties,
    'property_pages': property_pages, 'excluded': property_pages,
    'exchange_rates': exchange_rates,
}


def picture(picture_id: str, title: str = 'Departamento en arriendo') -> str:
    """A picture of a gallery, as a listing's page embeds it: with the listing's title."""
    return (
        f'{{"id":"{picture_id}","alt":"Imagen 1 de 19 de {title}",'
        '"width":1200,"height":675,"sanitized_title":"departamento-en-arriendo"}'
    )


def gallery(*picture_ids: str) -> str:
    return f'"pictures":[{",".join(picture(picture_id) for picture_id in picture_ids)}]'


def spec(name: str, text: str) -> str:
    """A specification, as a listing's page embeds it; both are written as JSON has them."""
    return f'{{"id":"{name}","text":"{text}"}}'


def specs_of(*pairs: tuple[str, str]) -> str:
    return (
        '{"id":"technical_specifications","specs":[{"title":"Principales","attributes":['
        f'{",".join(spec(name, text) for name, text in pairs)}]}}]}}'
    )


def a_page(pictures: int = 3, published: date | None = None, fee: int | None = None) -> ListingPage:
    """What a page gave: a gallery of `pictures`, and the date and the fee it states."""
    ids = [f'88433{n}-MLC11956429418{n}_112026' for n in range(pictures)]
    return ListingPage(ids, published, fee, [['Dormitorios', '2']])


def a_listing(listing_id: str, kind: Kind = RENT_APARTMENT, **values: object) -> SimpleNamespace:
    """A row of the queue."""
    row = {
        'id': listing_id, 'url': f'https://portalinmobiliario.com/{listing_id}',
        'operation': kind.operation, 'property_type': kind.property_type,
        'attributes': ['2 dormitorios', '2 baños', '70 m² útiles'], 'price': 45.0,
        'currency': 'CLF',
    }
    return SimpleNamespace(**row | values)


def sql(statement: object, literal: bool = False) -> str:
    """The statement PostgreSQL would receive, on one line; `literal` writes its values in it."""
    options = {'compile_kwargs': {'literal_binds': True}} if literal else {}
    return ' '.join(str(statement.compile(dialect=postgresql.dialect(), **options)).split())


class FakeEngine:
    """An engine that answers each statement with the next of `results`, and keeps what it got."""

    def __init__(self, *results: list):
        self.results = list(results)
        self.statements: list = []
        self.rows: list[dict] = []  # what was sent next to a statement
        self.transactions = 0

    @contextlib.contextmanager
    def connect(self):
        yield self

    @contextlib.contextmanager
    def begin(self):
        self.transactions += 1
        yield self

    def execute(self, statement: object, rows: list[dict] = ()) -> 'FakeResult':
        self.statements.append(statement)
        self.rows += rows
        return FakeResult(self.results.pop(0) if self.results else [])


class FakeResult(list):
    def all(self) -> list:
        return list(self)

    def one(self) -> object:
        (row,) = self
        return row

    def first(self) -> object:
        return self[0] if self else None


class ParseSpecsTest(unittest.TestCase):
    def test_the_pairs_in_page_order(self):
        page = 'window.__PRELOADED_STATE__ = {' + specs_of(
            ('Superficie total', '123 m²'), ('Superficie útil', '110 m²'), ('Dormitorios', '4'),
            ('Amoblado', 'No'),
        ) + '}'
        self.assertEqual(parse_specs(page), [
            ['Superficie total', '123 m²'], ['Superficie útil', '110 m²'], ['Dormitorios', '4'],
            ['Amoblado', 'No'],
        ])

    def test_the_first_text_of_a_name(self):
        # A page repeats some of its specifications in another block further down.
        page = specs_of(('Dormitorios', '4'), ('Baños', '3')) + specs_of(
            ('Dormitorios', '5'), ('Estacionamientos', '2'), ('Baños', '1')
        )
        self.assertEqual(
            parse_specs(page), [['Dormitorios', '4'], ['Baños', '3'], ['Estacionamientos', '2']]
        )

    def test_a_hundred_names_at_most(self):
        page = specs_of(*[(f'Ambiente {n}', str(n)) for n in range(MAX_SPECS + 10)])
        specs = parse_specs(page)
        self.assertEqual(MAX_SPECS, 100)
        self.assertEqual(len(specs), 100)
        self.assertEqual(specs[0], ['Ambiente 0', '0'])
        self.assertEqual(specs[-1], ['Ambiente 99', '99'])

    def test_a_repeated_name_does_not_count_twice_towards_the_hundred(self):
        pairs = [(f'Ambiente {n}', str(n)) for n in range(99)]
        page = specs_of(*pairs, ('Ambiente 0', 'again'), ('Bodegas', '1'), ('Piscina', 'Sí'))
        self.assertEqual(parse_specs(page)[-1], ['Bodegas', '1'])

    def test_name_and_text_are_read_as_json(self):
        # The page writes "/" and the letters with an accent as JSON escapes, here and there.
        page = specs_of(
            ('Disponible desde', r'11\u002F01\u002F2027'),
            (r'Superficie \u00fatil', r'110 m\u00b2'),
        )
        self.assertEqual(
            parse_specs(page), [['Disponible desde', '11/01/2027'], ['Superficie útil', '110 m²']]
        )

    def test_a_text_may_be_empty(self):
        self.assertEqual(parse_specs(spec('Orientación', '')), [['Orientación', '']])

    def test_what_is_not_a_specification_is_left(self):
        for other in (
            picture('884335-MLC119564294186_112026'),       # an id with other keys after it
            '{"id":"price","type":"price","text":"UF 45"}',  # a key between the two
            '{"text":"3","id":"Dormitorios"}',               # the other order
            spec('A', '1'),                                  # a name of one letter
            spec('N' * 41, '1'),                             # a name longer than a name is
            spec('Descripción', 'x' * 61),                   # a text longer than a figure is
            spec('Dormitorios', '{"id":"x"}'),               # an object in the text's place
            spec(r'Ancho\q', '1'),                           # not a JSON string
        ):
            with self.subTest(other=other):
                self.assertEqual(parse_specs(other), [])

    def test_a_pair_that_cannot_be_read_does_not_stop_the_others(self):
        page = specs_of(('Dormitorios', '4'), (r'Ancho\q', '1'), ('Baños', '3'))
        self.assertEqual(parse_specs(page), [['Dormitorios', '4'], ['Baños', '3']])

    def test_a_pair_the_column_would_refuse_is_left_out(self):
        # jsonb takes neither the character 0 nor half a surrogate pair. Stored with one of
        # them, the row of the page is refused, and every later run asks for that page first.
        page = specs_of(
            ('Dormitorios', '4'), ('Vista', r'al mar \ud83c'), (r'Vista\u0000', 'al mar'),
            (r'\udf0a Vista', 'al mar'), ('Terraza', r'\u0000'), ('Baños', '3'),
        )
        self.assertEqual(parse_specs(page), [['Dormitorios', '4'], ['Baños', '3']])

    def test_a_whole_surrogate_pair_is_one_character(self):
        self.assertEqual(
            parse_specs(spec('Vista', r'al mar \ud83c\udf0a')), [['Vista', 'al mar \U0001f30a']]
        )

    def test_a_page_without_specifications(self):
        self.assertEqual(parse_specs('<html><body>Verifica que eres humano</body></html>'), [])


class GalleryTest(unittest.TestCase):
    def test_the_ids_in_the_order_of_the_gallery(self):
        ids = ['884335-MLC119564294186_112026', '922671-MLC121285219863_112026',
               '776757-MLC81360217425_122024']
        self.assertEqual(parse_picture_ids('{' + gallery(*ids) + '}'), ids)

    def test_a_picture_with_other_letters_than_mlc_is_one_of_the_gallery(self):
        # A page read without it would be stored short, and a read page is not asked again.
        ids = ['884335-MLA119564294186_112026', '922671-MLC121285219863_112026',
               '12345-MLB7000000001_052025', '1234567-MLU1_012020']
        self.assertEqual(parse_picture_ids(gallery(*ids)), ids)

    def test_only_the_first_gallery_of_the_page(self):
        # The logo of a project comes before the gallery, and other listings after it.
        own = ['884335-MLC119564294186_112026', '922671-MLC121285219863_112026']
        page = (
            '{"logo":{"id":"601234-MLC70000000001_062023"},' + gallery(*own)
            + ',"recommendations":[{' + gallery('700001-MLC80000000001_012026') + '}]}'
        )
        self.assertEqual(parse_picture_ids(page), own)

    def test_a_picture_that_is_there_twice_is_taken_once(self):
        first, second = '884335-MLC119564294186_112026', '922671-MLC121285219863_112026'
        self.assertEqual(parse_picture_ids(gallery(first, second, first)), [first, second])

    def test_an_id_of_another_shape_is_left(self):
        for other in (
            '8843-MLC119564294186_112026',      # four figures before the dash
            '88433500-MLC119564294186_112026',  # eight
            '884335-MXC119564294186_112026',    # not ML and a letter
            '884335-mlc119564294186_112026',
            '884335-MLC119564294186_1120',      # a short date
            '884335-MLC_112026',
            'MLC119564294186',                  # a listing
        ):
            with self.subTest(other=other):
                self.assertEqual(parse_picture_ids(gallery(other)), [])
                self.assertIsNone(PICTURE_ID_PATTERN.fullmatch(other))

    def test_a_bracket_in_the_title_does_not_cut_the_gallery(self):
        # Every picture repeats the title of its listing, whatever the owner wrote in it.
        ids = ['884335-MLC119564294186_112026', '922671-MLC121285219863_112026']
        for title in ('Depto 2D 2B [id: W20862]', r'Vista \"al parque\" ]}] 2D'):
            with self.subTest(title=title):
                pictures = ','.join(picture(picture_id, title) for picture_id in ids)
                self.assertEqual(parse_picture_ids(f'{{"pictures":[{pictures}],"a":1}}'), ids)

    def test_what_is_not_a_picture_with_an_id_is_left(self):
        page = '"pictures":[null,"x",7,{"alt":"x"},{"id":7},' + picture(
            '884335-MLC119564294186_112026') + ']'
        self.assertEqual(parse_picture_ids(page), ['884335-MLC119564294186_112026'])

    def test_a_gallery_that_cannot_be_read_is_not_an_empty_one(self):
        # A page read as if it had no pictures would be left so: it is not asked again.
        whole = gallery('884335-MLC119564294186_112026', '922671-MLC121285219863_112026')
        for page in (whole[:-1], whole[:60], whole.replace(',"width"', ';"width"')):
            with self.subTest(page=page[-40:]):
                with self.assertRaisesRegex(ValueError, 'a gallery that is not JSON'):
                    parse_picture_ids(page)

    def test_a_page_without_a_gallery(self):
        self.assertEqual(parse_picture_ids(specs_of(('Dormitorios', '4'))), [])
        self.assertEqual(parse_picture_ids('"pictures":[]'), [])


class FakePortal:
    """A client that answers every address with the page `text`, and keeps what it was asked."""

    def __init__(self, text: str = ''):
        self.text = text
        self.asked: list[str] = []

    def get(self, url: str, read):
        self.asked.append(url)
        return read(SimpleNamespace(text=self.text))


class FetchListingPageTest(unittest.TestCase):
    ADDRESS = 'https://portalinmobiliario.com/MLC-2414201527-departamento-_JM'

    def test_what_a_page_gives(self):
        ids = ['884335-MLC119564294186_112026', '922671-MLA121285219863_112026']
        portal = FakePortal(
            '<html>MLC2414201527 Publicado hoy {' + gallery(*ids) + ','
            + specs_of(('Superficie total', '123 m²'), ('Gastos comunes', '285.000 CLP')) + '}'
        )
        first_day = now_in_chile().date()
        page = fetch_listing_page(portal, 'MLC2414201527', self.ADDRESS)
        self.assertEqual(page.picture_ids, ids)
        self.assertIn(page.published_date, (first_day, now_in_chile().date()))
        self.assertEqual(page.common_expenses_clp, 285000)
        self.assertEqual(
            page.specs, [['Superficie total', '123 m²'], ['Gastos comunes', '285.000 CLP']]
        )

    def test_a_page_that_states_nothing(self):
        page = fetch_listing_page(FakePortal('<html>MLC2414201527</html>'), 'MLC2414201527',
                                  self.ADDRESS)
        self.assertEqual(page, ListingPage([], None, None, []))

    def test_it_asks_the_host_the_stored_address_redirects_to(self):
        portal = FakePortal('MLC2414201527')
        fetch_listing_page(portal, 'MLC2414201527', self.ADDRESS)
        fetch_listing_page(portal, 'MLC2414201527', self.ADDRESS.replace('//', '//www.'))
        self.assertEqual(
            portal.asked,
            ['https://www.portalinmobiliario.com/MLC-2414201527-departamento-_JM'] * 2,
        )

    def test_another_page_is_refused_so_that_the_client_tries_again(self):
        portal = FakePortal('<html><body>Verifica que eres humano</body></html>')
        with self.assertRaisesRegex(ValueError, 'not the page of the listing'):
            fetch_listing_page(portal, 'MLC2414201527', self.ADDRESS)

    def test_the_page_of_another_listing_is_refused_with_its_gallery(self):
        # The address of a listing that ended may lead to a page with those of others.
        portal = FakePortal('MLC1525161537 ' + gallery('884335-MLC119564294186_112026'))
        with self.assertRaisesRegex(ValueError, 'not the page of the listing'):
            fetch_listing_page(portal, 'MLC2414201527', self.ADDRESS)

    def test_a_listing_without_an_address_is_not_asked_for(self):
        portal = FakePortal('MLC2414201527')
        for address in (None, ''):
            with self.subTest(address=address):
                with self.assertRaisesRegex(PortalError, 'MLC2414201527 has no address stored'):
                    fetch_listing_page(portal, 'MLC2414201527', address)
        self.assertEqual(portal.asked, [])


class PublishedDateTest(unittest.TestCase):
    def test_an_approximate_date(self):
        for stated, published in (
            ('Publicado hoy', date(2026, 12, 7)),
            ('Publicado ayer', date(2026, 12, 6)),
            ('Publicado esta semana', date(2026, 12, 4)),
            ('Publicado hace 5 horas', date(2026, 12, 7)),
            ('Publicado hace una semana', date(2026, 11, 30)),
            ('Publicado hace 3 meses', date(2026, 9, 8)),
            ('Publicado hace 2 años', date(2024, 12, 7)),
            ('Publicado', None),
        ):
            with self.subTest(stated=stated):
                self.assertEqual(parse_published_date(stated, AT.date()), published)

    def test_a_date_before_the_calendar_is_no_date(self):
        # Only a ValueError makes the client try again: any other error would end the run.
        for amount in (3000, 10**12):
            with self.subTest(amount=amount):
                stated = f'Publicado hace {amount} años'
                self.assertIsNone(parse_published_date(stated, AT.date()))


class StatementsTest(unittest.TestCase):
    """What the reader sends, read as text: it has no database to run against here."""

    def statements(self) -> dict[str, object]:
        kinds = list(KINDS)
        unread = listing_details._Unread
        was = SimpleNamespace(checked_at=AT - timedelta(days=6), status='failed', attempts=1)
        put_back = listing_details._put_back_statements([
            unread('MLC1', 'failed', AT, None, 'x'), unread('MLC2', 'failed', AT, was, 'x'),
        ])
        return {
            'the queue': listing_details._queue(kinds, False, False, ['MLC9'], AT, 100),
            'the queue of a first load': listing_details._queue(kinds, True, False, [], AT, 20),
            'the queue without a fee': listing_details._queue(kinds, False, True, [], AT, 100),
            'where the pages stand': listing_details._standing(kinds, AT),
            'the covers that changed': listing_details._covers_changed(kinds),
            'the rates': listing_details._rates(AT.date()),
            'a page read': listing_details._page_row('MLC1', AT, 'read', a_page()),
            'a page that failed': listing_details._page_row('MLC1', AT, 'failed'),
            'a page that was gone': listing_details._page_row('MLC1', AT, 'gone'),
            'a new row taken away': put_back[0],
            'a row put back': put_back[1],
        }

    def test_each_compiles_for_postgresql_and_names_only_declared_columns(self):
        for name, statement in self.statements().items():
            with self.subTest(statement=name):
                named = re.findall(r'\b([a-z_]+)\.([a-z_0-9]+)\b', sql(statement))
                self.assertTrue(named)
                for table, column in named:
                    self.assertIn(table, TABLES)
                    self.assertIn(column, TABLES[table].c)

    def test_the_queue(self):
        self.assertEqual(
            sql(listing_details._queue([RENT_APARTMENT, RENT_HOUSE], False, False,
                                       ['MLC9', 'MLC8'], AT, 100), literal=True),
            'SELECT p.id, p.url, p.operation, p.property_type, p.attributes, p.price, p.currency '
            'FROM property_data AS p '
            'JOIN listing_kinds AS k '
            'ON k.operation = p.operation AND k.property_type = p.property_type '
            'LEFT OUTER JOIN property_pages AS g ON g.property_id = p.id '
            'WHERE p.delisted_at IS NULL '
            "AND (p.operation, p.property_type) IN (('rent', 'apartment'), ('rent', 'house')) "
            "AND p.id != ALL (ARRAY['MLC9', 'MLC8']) "
            'AND (g.property_id IS NULL '
            "OR g.status = 'failed' AND g.attempts < 3 AND g.checked_at < '2026-12-04 15:00:00' "
            "OR g.status = 'gone' AND g.attempts < 3 AND p.last_seen_at > g.checked_at) "
            'AND CAST(p.inserted_at AS DATE) > k.first_day '
            "ORDER BY g.property_id IS NOT NULL, p.operation != 'rent', p.inserted_at DESC, p.id "
            'LIMIT 100',
        )

    def test_a_first_load_is_asked_for_only_with_backlog(self):
        first_day = ' AND CAST(p.inserted_at AS DATE) > k.first_day'
        daily = sql(listing_details._queue([RENT_HOUSE], False, False, [], AT, 100))
        backlog = sql(listing_details._queue([RENT_HOUSE], True, False, [], AT, 100))
        self.assertIn(first_day, daily)
        self.assertEqual(backlog, daily.replace(first_day, ''))

    def test_the_queue_without_a_fee(self):
        self.assertEqual(
            sql(listing_details._queue([RENT_APARTMENT, RENT_HOUSE], False, True, ['MLC9'], AT,
                                       50), literal=True),
            'SELECT p.id, p.url, p.operation, p.property_type, p.attributes, p.price, p.currency '
            'FROM property_data AS p JOIN property_pages AS g ON g.property_id = p.id '
            'WHERE p.delisted_at IS NULL '
            "AND (p.operation, p.property_type) IN (('rent', 'apartment'), ('rent', 'house')) "
            "AND p.id != ALL (ARRAY['MLC9']) "
            "AND p.operation = 'rent' AND p.common_expenses_clp IS NULL AND g.status = 'read' "
            'ORDER BY g.checked_at, p.id LIMIT 50',
        )

    def test_the_row_of_a_page_read(self):
        page = ListingPage(['884335-MLA119564294186_112026'], None, None, [['Dormitorios', '4']])
        statement = listing_details._page_row('MLC1', AT, 'read', page)
        self.assertTrue(sql(statement).startswith(
            'INSERT INTO property_pages '
            '(property_id, checked_at, status, attempts, picture_ids, cover_at_read, specs) '
            'VALUES (%(property_id)s, %(checked_at)s, %(status)s, %(attempts)s, '
            '%(picture_ids)s::TEXT[], '
            '(SELECT property_data.cover_id FROM property_data '
            'WHERE property_data.id = %(id_1)s), %(specs)s::JSONB) ON CONFLICT'
        ))
        values = statement.compile(dialect=postgresql.dialect()).params
        self.assertEqual(
            {name: values[name] for name in (
                'property_id', 'checked_at', 'status', 'attempts', 'picture_ids', 'id_1', 'specs',
            )},
            {'property_id': 'MLC1', 'checked_at': AT, 'status': 'read', 'attempts': 0,
             'picture_ids': ['884335-MLA119564294186_112026'], 'id_1': 'MLC1',
             'specs': [['Dormitorios', '4']]},
        )

    def test_a_page_read_without_specifications_stores_an_empty_list(self):
        # None would be stored as the JSON null, which is not "no specifications read".
        statement = listing_details._page_row('MLC1', AT, 'read', ListingPage([], None, None, []))
        values = statement.compile(dialect=postgresql.dialect()).params
        self.assertEqual((values['specs'], values['picture_ids']), ([], []))

    def test_the_row_of_a_page_not_read(self):
        # It names neither the gallery nor the specifications: a new row takes the defaults
        # of its columns, and a stored one keeps what it has.
        for status in ('failed', 'gone'):
            with self.subTest(status=status):
                row = sql(listing_details._page_row('MLC1', AT, status), literal=True)
                self.assertTrue(row.startswith(
                    'INSERT INTO property_pages (property_id, checked_at, status, attempts) '
                    f"VALUES ('MLC1', '2026-12-07 15:00:00', '{status}', 1) ON CONFLICT"
                ))

    def test_what_a_row_that_exists_becomes(self):
        for statement in (
            listing_details._page_row('MLC1', AT, 'read', a_page()),
            listing_details._page_row('MLC1', AT, 'failed'),
        ):
            text = sql(statement)
            values = statement.compile(dialect=postgresql.dialect()).params
            conflict = text.partition(' ON CONFLICT ')[2]
            self.assertEqual(
                conflict,
                '(property_id) DO UPDATE SET checked_at = excluded.checked_at, '
                'status = excluded.status, '
                'attempts = CASE WHEN (excluded.status = %(status_1)s) THEN %(param_1)s '
                'ELSE property_pages.attempts + %(attempts_1)s END, '
                'picture_ids = CASE WHEN (cardinality(excluded.picture_ids) > %(cardinality_1)s) '
                'THEN excluded.picture_ids ELSE property_pages.picture_ids END, '
                'cover_at_read = CASE WHEN (excluded.status = %(status_1)s) '
                'THEN excluded.cover_at_read ELSE property_pages.cover_at_read END, '
                'specs = CASE WHEN (excluded.status = %(status_1)s) '
                'THEN excluded.specs ELSE property_pages.specs END '
                # A row that is read is left whole by a page that was not.
                'WHERE property_pages.status != %(status_2)s OR excluded.status = %(status_1)s',
            )
            self.assertEqual(
                [values[name] for name in
                 ('status_1', 'status_2', 'param_1', 'attempts_1', 'cardinality_1')],
                ['read', 'read', 0, 1, 0],
            )

    def test_a_row_that_exists_gets_every_declared_column_but_its_key(self):
        # SQLAlchemy takes any name there, and only warns about one that is no column.
        text = sql(listing_details._page_row('MLC1', AT, 'failed'))
        written = text.partition(' DO UPDATE SET ')[2].rpartition(' WHERE ')[0]
        self.assertEqual(
            re.findall(r'(?<![.\w])(\w+) = ', written),
            [column.name for column in property_pages.columns if not column.primary_key],
        )

    def test_rows_are_put_back_only_as_this_run_left_them(self):
        unread = listing_details._Unread
        was = SimpleNamespace(checked_at=datetime(2026, 12, 1, 9, 0), status='gone', attempts=2)
        statements = listing_details._put_back_statements([
            unread('MLC1', 'failed', AT, None, 'x'),
            unread('MLC2', 'failed', AT + timedelta(seconds=7), was, 'x'),
        ])
        self.assertEqual([sql(statement, literal=True) for statement in statements], [
            "DELETE FROM property_pages WHERE property_pages.property_id = 'MLC1' "
            "AND property_pages.checked_at = '2026-12-07 15:00:00'",
            "UPDATE property_pages SET checked_at='2026-12-01 09:00:00', status='gone', "
            "attempts=2 WHERE property_pages.property_id = 'MLC2' "
            "AND property_pages.checked_at = '2026-12-07 15:00:07'",
        ])

    def test_where_the_pages_stand(self):
        due = (
            "(g.property_id IS NULL OR g.status = 'failed' AND g.attempts < 3 "
            "AND g.checked_at < '2026-12-04 15:00:00' OR g.status = 'gone' AND g.attempts < 3 "
            'AND p.last_seen_at > g.checked_at)'
        )
        self.assertEqual(
            sql(listing_details._standing([RENT_HOUSE], AT), literal=True),
            f'SELECT count(*) FILTER (WHERE {due} AND CAST(p.inserted_at AS DATE) > k.first_day) '
            f'AS waiting, count(*) FILTER (WHERE {due} '
            'AND CAST(p.inserted_at AS DATE) <= k.first_day) AS first_load_waiting, '
            "count(*) FILTER (WHERE g.status IN ('failed', 'gone') AND g.attempts >= 3) "
            'AS left_alone FROM property_data AS p JOIN listing_kinds AS k '
            'ON k.operation = p.operation AND k.property_type = p.property_type '
            'LEFT OUTER JOIN property_pages AS g ON g.property_id = p.id '
            "WHERE p.delisted_at IS NULL AND (p.operation, p.property_type) IN (('rent', 'house'))",
        )

    def test_the_covers_that_changed(self):
        self.assertEqual(
            sql(listing_details._covers_changed([RENT_HOUSE]), literal=True),
            'SELECT p.operation, p.property_type, count(*) AS covers FROM property_data AS p '
            'JOIN property_pages AS g ON g.property_id = p.id WHERE p.delisted_at IS NULL '
            "AND (p.operation, p.property_type) IN (('rent', 'house')) AND g.status = 'read' "
            'AND p.cover_id IS DISTINCT FROM g.cover_at_read GROUP BY p.operation, p.property_type',
        )


class StoringTest(unittest.TestCase):
    def assert_same_statement(self, sent: object, expected: object) -> None:
        dialect = postgresql.dialect()
        self.assertEqual(
            (sql(sent), sent.compile(dialect=dialect).params),
            (sql(expected), expected.compile(dialect=dialect).params),
        )

    def test_a_page_read_is_one_transaction(self):
        engine = FakeEngine()
        page = a_page(3, date(2026, 11, 11), 285000)
        listing_details._save_page(engine, 'MLC1', AT, page)
        self.assertEqual(engine.transactions, 1)
        row, published, fee = engine.statements
        self.assert_same_statement(row, listing_details._page_row('MLC1', AT, 'read', page))
        # The date is written once: the page gives it as "hace 3 meses".
        self.assertEqual(
            sql(published, literal=True),
            "UPDATE property_data SET published_date_approx='2026-11-11' "
            "WHERE property_data.id = 'MLC1' AND property_data.published_date_approx IS NULL",
        )
        self.assertEqual(
            sql(fee, literal=True),
            "UPDATE property_data SET common_expenses_clp=285000 WHERE property_data.id = 'MLC1'",
        )

    def test_a_page_that_states_neither_date_nor_fee_writes_only_its_row(self):
        engine = FakeEngine()
        listing_details._save_page(engine, 'MLC1', AT, a_page())
        self.assertEqual(len(engine.statements), 1)

    def test_a_fee_of_zero_is_a_fee(self):
        engine = FakeEngine()
        listing_details._save_page(engine, 'MLC1', AT, a_page(fee=0))
        self.assertEqual(len(engine.statements), 2)

    def test_a_page_not_read_gives_back_its_row_as_it_was(self):
        was = SimpleNamespace(checked_at=AT - timedelta(days=5), status='failed', attempts=1)
        engine = FakeEngine([was])
        self.assertIs(listing_details._save_unread(engine, 'MLC1', AT, 'failed'), was)
        self.assertEqual(engine.transactions, 1)
        self.assertEqual(
            sql(engine.statements[0], literal=True),
            'SELECT property_pages.checked_at, property_pages.status, property_pages.attempts '
            "FROM property_pages WHERE property_pages.property_id = 'MLC1'",
        )
        self.assert_same_statement(
            engine.statements[1], listing_details._page_row('MLC1', AT, 'failed')
        )

    def test_a_page_never_asked_before_has_no_row_to_give_back(self):
        engine = FakeEngine([])
        self.assertIsNone(listing_details._save_unread(engine, 'MLC1', AT, 'gone'))
        self.assert_same_statement(
            engine.statements[1], listing_details._page_row('MLC1', AT, 'gone')
        )

    def test_the_rows_of_a_block_go_back_in_one_transaction(self):
        engine = FakeEngine()
        unread = listing_details._Unread
        listing_details._put_back(
            engine, [unread(f'MLC{n}', 'failed', AT, None, 'x') for n in range(10)]
        )
        self.assertEqual((engine.transactions, len(engine.statements)), (1, 10))


class WaitingTest(unittest.TestCase):
    def waiting(self, in_queue: int, max_pages: int) -> tuple[list[str], list[tuple[int, int]]]:
        """The ids `_waiting` gives from a queue of `in_queue`, and each reading of it:
        how many ids it left out and how many it asked for."""
        queue = [a_listing(f'MLC{n}') for n in range(in_queue)]
        readings: list[tuple[int, int]] = []

        def lot(kinds, backlog, without_fee, given, now, size):
            readings.append((len(given), size))
            return [listing for listing in queue if listing.id not in given][:size]

        # The statement is the lot itself here, so the connection hands it back as its rows.
        engine = mock.MagicMock()
        engine.connect.return_value.__enter__.return_value.execute.side_effect = FakeResult
        with mock.patch.object(listing_details, '_queue', side_effect=lot):
            given = [listing.id for listing in listing_details._waiting(
                engine, [RENT_APARTMENT], max_pages, False, False
            )]
        return given, readings

    def test_the_queue_is_read_a_hundred_at_a_time_without_what_was_given(self):
        given, readings = self.waiting(in_queue=1000, max_pages=250)
        self.assertEqual(given, [f'MLC{n}' for n in range(250)])
        self.assertEqual(readings, [(0, 100), (100, 100), (200, 50)])

    def test_it_ends_when_the_queue_is_empty(self):
        given, readings = self.waiting(in_queue=120, max_pages=500)
        self.assertEqual(len(given), 120)
        self.assertEqual(readings, [(0, 100), (100, 100), (120, 100)])

    def test_no_page_allowed_no_reading(self):
        self.assertEqual(self.waiting(in_queue=10, max_pages=0), ([], []))

    def test_what_a_reading_is_asked_with(self):
        engine = FakeEngine([a_listing('MLC1')], [])
        with mock.patch.object(listing_details, '_queue', return_value='the queue') as queue:
            list(listing_details._waiting(engine, [RENT_HOUSE], 7, True, False))
        kinds, backlog, without_fee, given, now, size = queue.call_args_list[0].args
        self.assertEqual((kinds, backlog, without_fee, size), ([RENT_HOUSE], True, False, 7))
        self.assertLess(abs(now_in_chile() - now), timedelta(minutes=1))
        self.assertEqual(engine.statements, ['the queue', 'the queue'])


class FakeClient:
    """The reader's client: `attempts` is what the test says each page cost."""

    def __init__(self):
        self.attempts = 0

    def __enter__(self) -> 'FakeClient':
        return self

    def __exit__(self, *exc_info: object) -> None:
        pass


class ReaderTest(unittest.TestCase):
    def setUp(self):
        # Without a handler the warnings of the reader would be printed among the results.
        handler = logging.NullHandler()
        listing_details.logger.addHandler(handler)
        self.addCleanup(listing_details.logger.removeHandler, handler)

    def read(self, answers: list, max_pages: int = 1000, requests_a_page: int = 1,
             listings: list | None = None, before: object = None,
             **options: object) -> SimpleNamespace:
        """Run the reader over one waiting page for each of `answers`: a page, or the error
        its request ends with. `before` is the row a page not read had. What the reader
        called is given back; `error` is what it ended with."""
        remaining = iter(answers)
        listings = listings or [a_listing(f'MLC{n}') for n in range(1, len(answers) + 1)]

        def fetch(portal: FakeClient, listing_id: str, url: str) -> ListingPage:
            portal.attempts += requests_a_page
            answer = next(remaining)
            if isinstance(answer, Exception):
                raise answer
            return answer

        with (
            mock.patch.object(listing_details, 'PortalClient', return_value=FakeClient()) as portal,
            mock.patch.object(
                listing_details, '_waiting', return_value=iter(listings)
            ) as waiting,
            mock.patch.object(listing_details, 'fetch_listing_page', side_effect=fetch) as fetched,
            mock.patch.object(listing_details, '_save_page') as save_page,
            mock.patch.object(listing_details, '_save_unread', return_value=before) as save_unread,
            mock.patch.object(listing_details, '_put_back') as put_back,
            mock.patch.object(listing_details, '_log_outcome') as log_outcome,
            mock.patch.object(listing_details.time, 'sleep') as sleep,
        ):
            order: list[str] = []
            put_back.side_effect = lambda *arguments: order.append('_put_back')
            log_outcome.side_effect = lambda *arguments: order.append('_log_outcome')
            called = SimpleNamespace(
                portal=portal, waiting=waiting, fetch=fetched, save_page=save_page,
                save_unread=save_unread, put_back=put_back, log_outcome=log_outcome,
                order=order, sleep=sleep, error=None,
            )
            try:
                read_listing_pages('engine', [RENT_APARTMENT], max_pages, **options)
            except RuntimeError as error:
                called.error = str(error)
        called.asked = [call.args[1] for call in fetched.call_args_list]
        called.tally = log_outcome.call_args.args[2] if log_outcome.called else None
        return called

    def assert_is_now(self, moment: datetime) -> None:
        self.assertLess(abs(now_in_chile() - moment), timedelta(minutes=1))

    def test_each_waiting_page_is_asked_for_once_as_a_phone_after_a_pause(self):
        pages = [a_page(11), a_page(41), a_page(0)]
        called = self.read(pages, pause=2.5)
        called.portal.assert_called_once_with('safari_ios')
        self.assertEqual(called.asked, ['MLC1', 'MLC2', 'MLC3'])
        self.assertEqual(
            called.fetch.call_args_list[0].args[2], 'https://portalinmobiliario.com/MLC1'
        )
        self.assertEqual(called.sleep.call_args_list, [mock.call(2.5)] * 3)
        self.assertEqual(
            [(call.args[1], call.args[3]) for call in called.save_page.call_args_list],
            list(zip(['MLC1', 'MLC2', 'MLC3'], pages)),
        )
        self.assert_is_now(called.save_page.call_args.args[2])
        self.assertIsNone(called.error)
        called.save_unread.assert_not_called()
        called.put_back.assert_not_called()
        called.log_outcome.assert_called_once()
        self.assertEqual((called.tally.asked, called.tally.galleries), (3, [11, 41, 0]))

    def test_the_queue_is_the_one_the_command_names(self):
        for options in ({}, {'backlog': True}, {'without_fee': True}):
            with self.subTest(options=options):
                called = self.read([a_page()], max_pages=7, **options)
                called.waiting.assert_called_once_with(
                    'engine', [RENT_APARTMENT], 7, options.get('backlog', False),
                    options.get('without_fee', False),
                )
                self.assertEqual(
                    called.log_outcome.call_args.args[:2], ('engine', [RENT_APARTMENT])
                )

    def test_the_pause_is_one_second_when_none_is_given(self):
        self.assertEqual(self.read([a_page()]).sleep.call_args_list, [mock.call(1.0)])

    def test_a_page_that_fails_or_is_gone_is_stored_so_and_the_run_goes_on(self):
        called = self.read([VERIFICATION, GONE, a_page()])
        self.assertEqual(
            [(call.args[1], call.args[3]) for call in called.save_unread.call_args_list],
            [('MLC1', 'failed'), ('MLC2', 'gone')],
        )
        self.assert_is_now(called.save_unread.call_args.args[2])
        self.assertEqual([call.args[1] for call in called.save_page.call_args_list], ['MLC3'])
        tally = called.tally
        self.assertEqual(
            (tally.asked, tally.failed, tally.gone, len(tally.galleries)), (3, 1, 1, 1)
        )
        self.assertIsNone(called.error)

    def test_ten_failed_in_a_row_end_the_run_and_their_rows_go_back(self):
        called = self.read([a_page(), a_page(), *[VERIFICATION] * 10, a_page()])
        self.assertEqual(
            called.error,
            '10 pages in a row failed, after 2 that were read. The error that repeated: not the '
            'page of the listing (HTTP 200). The portal may be blocking requests; the rows of '
            'those pages are as they were before, so they are asked again.',
        )
        self.assertEqual(len(called.asked), 12)  # the page after the ten is not asked for
        # The last line says where the pages stand once the rows went back.
        self.assertEqual(called.order, ['_put_back', '_log_outcome'])
        called.put_back.assert_called_once()
        streak = called.put_back.call_args.args[1]
        self.assertEqual([unread.listing_id for unread in streak],
                         [f'MLC{n}' for n in range(3, 13)])
        self.assertEqual({unread.status for unread in streak}, {'failed'})
        # The last line comes all the same, and counts the ten.
        self.assertEqual((called.tally.asked, called.tally.failed), (12, 10))

    def test_each_row_goes_back_with_what_this_run_wrote_and_what_it_held_before(self):
        was = SimpleNamespace(checked_at=AT, status='failed', attempts=1)
        called = self.read([VERIFICATION] * 10, before=was)
        streak = called.put_back.call_args.args[1]
        self.assertEqual(
            [(unread.listing_id, unread.checked_at) for unread in streak],
            [(call.args[1], call.args[2]) for call in called.save_unread.call_args_list],
        )
        self.assertEqual([unread.before for unread in streak], [was] * 10)

    def test_the_error_that_repeated_is_the_one_most_of_the_ten_had(self):
        called = self.read([VERIFICATION, *[FORBIDDEN] * 7, *[VERIFICATION] * 2])
        self.assertIn('The error that repeated: not a 200 (HTTP 403).', called.error)

    def test_a_page_read_in_between_starts_the_count_again(self):
        called = self.read([*[VERIFICATION] * 9, a_page(), *[VERIFICATION] * 9])
        self.assertIsNone(called.error)
        called.put_back.assert_not_called()
        self.assertEqual((called.tally.asked, called.tally.failed), (19, 18))

    def test_failed_and_gone_are_counted_apart(self):
        called = self.read([*[VERIFICATION] * 9, *[GONE] * 9, *[VERIFICATION] * 9])
        self.assertIsNone(called.error)
        called.put_back.assert_not_called()

    def test_ten_gone_in_a_row_end_the_run_too_and_their_rows_stay(self):
        # Put back, the same ten would be the first of the next run, and end it as well.
        called = self.read([a_page(), *[VERIFICATION] * 4, *[GONE] * 10, a_page()])
        self.assertEqual(
            called.error,
            '10 pages in a row were gone, after 1 that were read. The error that repeated: '
            'HTTP 404. The portal may be blocking requests; those pages are asked again once a '
            'sync finds their listings.',
        )
        called.put_back.assert_not_called()
        self.assertEqual(len(called.asked), 15)
        self.assertEqual((called.tally.failed, called.tally.gone), (4, 10))

    def test_pages_gone_never_end_a_run_that_reads_again_those_without_a_fee(self):
        # Their rows stay `read`: the same ones come first in every later run of that queue.
        called = self.read([*[GONE] * 12, a_page()], without_fee=True)
        self.assertIsNone(called.error)
        self.assertEqual((called.tally.gone, len(called.tally.galleries)), (12, 1))
        # A refusal of the portal still ends it.
        called = self.read([GONE, *[VERIFICATION] * 10, a_page()], without_fee=True)
        self.assertIn('10 pages in a row failed, after 0 that were read.', called.error)
        self.assertEqual(len(called.asked), 11)

    def test_a_run_in_which_every_page_failed_is_an_error(self):
        for pages in (2, 9):
            with self.subTest(pages=pages):
                called = self.read([VERIFICATION] * pages)
                self.assertEqual(
                    called.error,
                    f'The {pages} pages asked for failed. The error that repeated: not the page '
                    'of the listing (HTTP 200). The portal may be blocking requests.',
                )
                # Too few to tell a refusal from pages that fail by themselves: they wait.
                called.put_back.assert_not_called()
                called.log_outcome.assert_called_once()

    def test_one_page_that_fails_alone_is_no_error(self):
        self.assertIsNone(self.read([VERIFICATION]).error)
        self.assertIsNone(self.read([]).error)

    def test_failed_and_gone_without_a_page_read_are_no_error(self):
        self.assertIsNone(self.read([VERIFICATION, GONE, VERIFICATION]).error)

    def test_the_requests_of_a_run_are_three_a_page_allowed(self):
        with self.assertLogs(listing_details.logger, 'WARNING') as logs:
            called = self.read(
                [VERIFICATION, VERIFICATION, a_page(), a_page()], max_pages=4, requests_a_page=6
            )
        # 6, 12 and 18 requests: the run goes on at 3 x 4 and ends once it is past them.
        self.assertEqual(called.asked, ['MLC1', 'MLC2', 'MLC3'])
        self.assertIsNone(called.error)
        called.put_back.assert_not_called()
        called.log_outcome.assert_called_once()
        self.assertEqual(
            logs.records[-1].getMessage(),
            'The pages stop here: 18 requests for 3 pages, more than 3 for each of the 4 allowed',
        )

    def test_no_page_is_asked_for_after_the_deadline(self):
        with self.assertLogs(listing_details.logger, 'WARNING') as logs:
            called = self.read([a_page()] * 3, deadline=now_in_chile() - timedelta(seconds=1))
        self.assertEqual(called.asked, [])
        called.sleep.assert_not_called()
        self.assertEqual(called.tally.asked, 0)
        self.assertIn('The pages stop here: it is past ', logs.records[0].getMessage())

    def test_a_deadline_still_ahead_stops_nothing(self):
        called = self.read([a_page()] * 3, deadline=now_in_chile() + timedelta(hours=1))
        self.assertEqual(len(called.asked), 3)

    def test_a_page_with_as_many_specifications_as_are_kept_is_said_and_stored(self):
        def stating(names: int) -> ListingPage:
            return ListingPage([], None, None, [[f'Ambiente {n}', 'Sí'] for n in range(names)])

        with self.assertLogs(listing_details.logger, 'WARNING') as logs:
            called = self.read([stating(MAX_SPECS - 1), stating(MAX_SPECS)])
        self.assertEqual(
            [record.getMessage() for record in logs.records],
            ['The page of MLC2 states 100 specifications or more: what it states after them is '
             'not stored'],
        )
        self.assertEqual([call.args[1] for call in called.save_page.call_args_list],
                         ['MLC1', 'MLC2'])

    def test_what_the_last_line_counts(self):
        project = a_listing('MLC1', attributes=['1 a 2 dormitorios', '43 - 53 m² útiles'])
        house = a_listing('MLC2', RENT_HOUSE, price=2500000.0, currency='CLP')
        sale = a_listing('MLC3', KINDS[2], price=12000.0, currency='CLF')
        called = self.read(
            [a_page(9, None, 120000), a_page(27, date(2026, 10, 19), 480000),
             a_page(19, None, 90000), a_page(5, date(2026, 11, 11))],
            listings=[project, house, sale, a_listing('MLC4', RENT_HOUSE)],
        )
        tally = called.tally
        self.assertEqual(
            (tally.asked, tally.galleries, tally.of_projects, tally.with_date, tally.with_fee),
            (4, [9, 27, 19, 5], 1, 2, 3),
        )
        # Of the three fees, only the one of a house for rent.
        self.assertEqual(tally.house_fees, [(480000, 2500000.0, 'CLP')])


class DailyStepTest(unittest.TestCase):
    def test_what_it_stores_of_a_listing_without_a_picture(self):
        engine = FakeEngine([('MLC1', 'https://portalinmobiliario.com/MLC-1-x-_JM', 0)])
        portal = mock.MagicMock()
        portal.__enter__.return_value = portal
        picture = SimpleNamespace(
            content=b'RIFF', headers={'content-type': 'image/webp'}, raise_for_status=lambda: None
        )
        with (
            mock.patch.object(listing_details, 'PortalClient', return_value=portal),
            mock.patch.object(listing_details, 'fetch_listing_page',
                              return_value=a_page(3, date(2026, 11, 11), 285000)) as fetch,
            mock.patch.object(listing_details, 'SupabaseStorage') as storage,
            mock.patch.object(listing_details.requests.Session, 'get',
                              return_value=picture) as get,
            mock.patch.object(listing_details.time, 'sleep'),
            self.assertLogs(listing_details.logger, 'INFO') as logs,
        ):
            listing_details.download_listing_details(engine)
        fetch.assert_called_once_with(portal, 'MLC1', 'https://portalinmobiliario.com/MLC-1-x-_JM')
        self.assertEqual(
            get.call_args.args,
            ('https://http2.mlstatic.com/D_NQ_NP_2X_884330-MLC119564294180_112026-F.webp',),
        )
        storage.return_value.upload.assert_called_once_with('MLC1/00.webp', b'RIFF', 'image/webp')
        pending, *written = [sql(statement) for statement in engine.statements]
        self.assertIn('WHERE property_data.delisted_at IS NULL AND coalesce(anon_1.n, ', pending)
        self.assertEqual(
            [re.match(r'(INSERT INTO|UPDATE) (\w+)( SET \w+)?', text).group() for text in written],
            ['UPDATE property_data SET common_expenses_clp', 'INSERT INTO property_pictures',
             'UPDATE property_data SET published_date_approx'],
        )
        (row,) = engine.rows
        self.assertEqual(
            [row[name] for name in ('property_id', 'position', 'source_id', 'storage_path')],
            ['MLC1', 0, '884330-MLC119564294180_112026', 'MLC1/00.webp'],
        )
        self.assertEqual(
            logs.records[-1].getMessage(),
            'Listing details done: 1 pictures saved, 0 listings failed',
        )


class OutcomeTest(unittest.TestCase):
    def outcome(self, tally, *results: list, kinds=(RENT_APARTMENT,)) -> tuple[list[str], int]:
        """The lines `_log_outcome` writes, and how many statements it sent."""
        engine = FakeEngine(*results)
        with self.assertLogs(listing_details.logger, 'INFO') as logs:
            listing_details._log_outcome(engine, list(kinds), tally)
        return [record.getMessage() for record in logs.records], len(engine.statements)

    def test_the_last_line(self):
        tally = listing_details._Tally(
            asked=100, gone=2, failed=1, of_projects=9, with_date=71, with_fee=64,
            galleries=[11, *[20] * 95, 41],
        )
        lines, statements = self.outcome(tally, [(3, 12, 4)], [])
        self.assertEqual(
            lines[-1],
            'Pages: 100 asked, 97 read (9 of projects), 2 gone, 1 failed; galleries 11 to 41 '
            'pictures; 71 with a date, 64 with a fee; 3 waiting, 12 of the first load waiting, '
            '4 left alone',
        )
        self.assertEqual(statements, 2)  # no rates without the fee of a house

    def test_the_last_line_of_a_run_that_read_nothing(self):
        lines, _ = self.outcome(listing_details._Tally(), [(5, 0, 0)], [])
        self.assertEqual(
            lines[-1],
            'Pages: 0 asked, 0 read (0 of projects), 0 gone, 0 failed; no gallery; 0 with a '
            'date, 0 with a fee; 5 waiting, 0 of the first load waiting, 0 left alone',
        )

    def test_the_covers_that_changed_per_kind_of_the_run(self):
        lines, _ = self.outcome(
            listing_details._Tally(), [(0, 0, 0)], [('rent', 'house', 14)],
            kinds=(RENT_APARTMENT, RENT_HOUSE),
        )
        self.assertEqual(
            lines[0], 'Covers changed since their page was read: rent-apartment 0, rent-house 14'
        )

    def test_the_fees_of_the_houses_as_a_share_of_the_rent(self):
        tally = listing_details._Tally(house_fees=[
            (100000, 2000000.0, 'CLP'),  # 5%
            (30000, 50.0, 'CLF'),        # 1.5% of 1,950,000
            (19000, 1000.0, 'USD'),      # 2% of 950,000: not under it
            (500, 900.0, 'EUR'),         # no rate stored, so no share
            (500, None, 'CLP'),          # no rent, so no share
        ])
        lines, statements = self.outcome(
            tally, [(0, 0, 0)], [], [('CLF', 39000), ('USD', 950)]
        )
        self.assertEqual(
            lines[0], 'Houses for rent: 5 with a fee, 1 of them under 2% of the rent'
        )
        self.assertEqual(statements, 3)


class PartsTest(unittest.TestCase):
    def test_a_card_that_gives_ranges_is_a_project_s(self):
        # The rule of the view all_listings_v: like '% a %' or like '% - %'.
        for attributes, project in (
            (['1 a 2 dormitorios', '1 a 2 baños', '43 - 53 m² útiles'], True),
            (['3 dormitorios', '2 baños', '43 - 53 m² útiles'], True),
            (['Estudio a 2 dormitorios'], True),
            (['3 dormitorios', '2 baños', '70 m² útiles'], False),
            (['a 2', '2 a', '43-53 m²'], False),
            ([], False),
            (None, False),
        ):
            with self.subTest(attributes=attributes):
                self.assertIs(listing_details._is_project(attributes), project)

    def test_the_reason_of_an_error_names_no_listing(self):
        timed_out = PortalError(
            'No usable answer from https://www.portalinmobiliario.com/MLC-1 in 5 attempts; '
            'last: Failed to perform, curl: (28) Connection timed out after 10002 milliseconds.'
        )
        for error, reason in (
            (VERIFICATION, 'not the page of the listing (HTTP 200)'),
            (FORBIDDEN, 'not a 200 (HTTP 403)'),
            (GONE, 'HTTP 404'),
            (PortalGone('HTTP 410 from https://www.portalinmobiliario.com/MLC-2'), 'HTTP 410'),
            (timed_out,
             'Failed to perform, curl: (28) Connection timed out after 10002 milliseconds.'),
        ):
            with self.subTest(error=str(error)[-40:]):
                self.assertEqual(listing_details._reason(error), reason)


class CommandTest(unittest.TestCase):
    def run_command(self, *arguments: str, loaded: tuple[Kind, ...] = KINDS) -> SimpleNamespace:
        """Run the reader's command with `arguments` where `loaded` are the kinds searched."""
        steps: list[str] = []
        awake = mock.MagicMock()
        awake.return_value.__enter__.side_effect = lambda: steps.append('awake')
        awake.return_value.__exit__.side_effect = lambda *exc_info: steps.append('asleep')
        stderr = io.StringIO()
        with (
            mock.patch('sys.argv', ['listing_details', *arguments]),
            mock.patch.object(listing_details, 'keep_awake', awake),
            mock.patch.object(listing_details, 'get_engine') as get_engine,
            mock.patch.object(listing_details, 'loaded_kinds', return_value=list(loaded)),
            mock.patch.object(
                listing_details, 'read_listing_pages',
                side_effect=lambda *arguments, **options: steps.append('read'),
            ) as read,
            mock.patch.object(logging, 'basicConfig'),
            contextlib.redirect_stderr(stderr),
        ):
            ended = SimpleNamespace(read=read, get_engine=get_engine, steps=steps, code=None)
            try:
                listing_details.main()
            except SystemExit as stop:
                ended.code = stop.code
        ended.said = stderr.getvalue()
        return ended

    def test_it_does_not_start_without_a_number_of_pages(self):
        ended = self.run_command('--kinds', 'rent-house', '--backlog')
        self.assertEqual(ended.code, 2)
        self.assertIn('--max-pages', ended.said)
        ended.get_engine.assert_not_called()
        self.assertEqual(ended.steps, [])

    def test_an_unknown_kind_ends_it_before_anything_is_asked(self):
        ended = self.run_command('--max-pages', '20', '--kinds', 'rent-house', 'sales')
        self.assertEqual(ended.code, 2)
        self.assertIn(
            'unknown kind sales: the kinds are rent-apartment, rent-house, sale-house, '
            'sale-apartment', ended.said,
        )
        ended.get_engine.assert_not_called()
        self.assertEqual(ended.steps, [])

    def test_backlog_and_without_fee_are_two_queues(self):
        ended = self.run_command('--max-pages', '20', '--backlog', '--without-fee')
        self.assertEqual(ended.code, 2)
        ended.get_engine.assert_not_called()

    def test_a_negative_number_is_refused(self):
        for arguments in (('--max-pages', '-1'), ('--max-pages', '5', '--pause', '-2')):
            with self.subTest(arguments=arguments):
                ended = self.run_command(*arguments)
                self.assertEqual(ended.code, 2)
                ended.get_engine.assert_not_called()

    def test_the_kinds_named_with_spaces_or_commas_in_the_order_of_a_run(self):
        for words in (('sale-apartment', 'sale-house'), ('sale-apartment,sale-house',)):
            with self.subTest(words=words):
                ended = self.run_command('--kinds', *words, '--backlog', '--max-pages', '2000')
                self.assertIsNone(ended.code)
                ended.read.assert_called_once_with(
                    ended.get_engine.return_value, [KINDS[2], KINDS[3]], 2000, backlog=True,
                    without_fee=False, pause=1.0,
                )

    def test_without_kinds_it_reads_the_loaded_ones(self):
        ended = self.run_command('--max-pages', '600', '--pause', '4',
                                 loaded=(RENT_APARTMENT, RENT_HOUSE))
        ended.read.assert_called_once_with(
            ended.get_engine.return_value, [RENT_APARTMENT, RENT_HOUSE], 600, backlog=False,
            without_fee=False, pause=4.0,
        )

    def test_without_fee_is_passed_on(self):
        ended = self.run_command('--without-fee', '--max-pages', '500')
        ended.read.assert_called_once_with(
            ended.get_engine.return_value, list(KINDS), 500, backlog=False, without_fee=True,
            pause=1.0,
        )

    def test_the_pc_is_kept_awake_while_it_reads(self):
        ended = self.run_command('--max-pages', '20')
        self.assertEqual(ended.steps, ['awake', 'read', 'asleep'])

    def test_a_kind_not_searched_yet_is_not_read(self):
        ended = self.run_command('--max-pages', '20', '--kinds', 'rent-house', 'sale-house',
                                 loaded=(RENT_APARTMENT, RENT_HOUSE))
        self.assertEqual(ended.code, 'Not searched yet, so there is no page to read: sale-house')
        ended.read.assert_not_called()

    def test_no_kind_loaded_no_page_to_read(self):
        ended = self.run_command('--max-pages', '20', loaded=())
        self.assertEqual(ended.code, 'No kind is loaded yet: there is no page to read')
        ended.read.assert_not_called()


class AwakeTest(unittest.TestCase):
    @contextlib.contextmanager
    def system(self, platform: str, answer: int = 0x80000000):
        """A system named `platform` whose SetThreadExecutionState gives `answer`."""
        set_state = mock.Mock(return_value=answer)
        with (
            mock.patch.object(awake, 'sys', SimpleNamespace(platform=platform)),
            mock.patch.object(awake.ctypes, 'WinDLL', create=True) as library,
        ):
            library.return_value.SetThreadExecutionState = set_state
            yield set_state

    def test_windows_is_asked_while_the_block_runs_and_no_longer(self):
        with self.system('win32') as set_state:
            with awake.keep_awake():
                # In use and until told otherwise: ES_CONTINUOUS | ES_SYSTEM_REQUIRED.
                self.assertEqual(set_state.call_args_list, [mock.call(0x80000001)])
            self.assertEqual(
                set_state.call_args_list, [mock.call(0x80000001), mock.call(0x80000000)]
            )

    def test_the_request_ends_with_a_block_that_fails_too(self):
        with self.system('win32') as set_state:
            with self.assertRaises(KeyboardInterrupt):
                with awake.keep_awake():
                    raise KeyboardInterrupt
            self.assertEqual(set_state.call_args_list[-1], mock.call(0x80000000))

    def test_a_refusal_is_said_and_the_block_runs(self):
        ran = []
        with self.system('win32', answer=0), self.assertLogs(awake.logger, 'WARNING') as logs:
            with awake.keep_awake():
                ran.append(True)
        self.assertEqual(ran, [True])
        self.assertIn('the PC may go to sleep', logs.records[0].getMessage())

    def test_nothing_is_asked_of_another_system(self):
        # The daily job runs on Linux, where ctypes has no WinDLL at all.
        ran = []
        with self.system('linux') as set_state:
            with awake.keep_awake():
                ran.append(True)
            set_state.assert_not_called()
        self.assertEqual(ran, [True])


class RouteTest(unittest.TestCase):
    """The proxy is the daily job's: a request from anywhere else goes out directly."""

    ADDRESS = 'http://user:s3cret@proxy.example:8000'

    def client(self, **variables: str) -> tuple[str | None, list[str]]:
        """The proxy a client takes where PORTAL_PROXY_URL is set and `variables` are, and
        what it logs."""
        with (
            mock.patch.dict(os.environ, {'PORTAL_PROXY_URL': self.ADDRESS, **variables}),
            mock.patch.object(portal_client, 'load_dotenv'),
            self.assertLogs(portal_client.logger, 'INFO') as logs,
        ):
            for name in ('GITHUB_ACTIONS', 'PORTAL_USE_PROXY'):
                if name not in variables:
                    os.environ.pop(name, None)
            with PortalClient('safari_ios') as portal:
                proxy = portal._proxy
                # What the log says and where the requests go are one thing.
                self.assertEqual(portal._session.proxies, {'all': proxy} if proxy else {})
        return proxy, [record.getMessage() for record in logs.records]

    def test_directly_whatever_the_environment_holds(self):
        proxy, lines = self.client()
        self.assertIsNone(proxy)
        self.assertEqual(
            lines[0],
            'Portal requests as safari_ios, directly (the proxy is used only on GitHub, or with '
            'PORTAL_USE_PROXY=1)',
        )

    def test_through_the_proxy_on_github(self):
        proxy, lines = self.client(GITHUB_ACTIONS='true')
        self.assertEqual(proxy, self.ADDRESS)
        self.assertEqual(lines[0], 'Portal requests as safari_ios, through the proxy')

    def test_through_the_proxy_where_it_is_asked_for(self):
        proxy, lines = self.client(PORTAL_USE_PROXY='1')
        self.assertEqual(proxy, self.ADDRESS)
        self.assertEqual(lines[0], 'Portal requests as safari_ios, through the proxy')

    def test_any_other_value_is_not_asking_for_it(self):
        for variables in (
            {'GITHUB_ACTIONS': 'TRUE'}, {'GITHUB_ACTIONS': '1'}, {'GITHUB_ACTIONS': ''},
            {'PORTAL_USE_PROXY': 'true'}, {'PORTAL_USE_PROXY': '0'}, {'PORTAL_USE_PROXY': ''},
            {'PORTAL_USE_PROXY': ' 1'}, {'GITHUB_ACTIONS': 'false', 'PORTAL_USE_PROXY': 'yes'},
        ):
            with self.subTest(variables=variables):
                self.assertIsNone(self.client(**variables)[0])

    def test_on_github_without_an_address_it_says_so(self):
        proxy, lines = self.client(GITHUB_ACTIONS='true', PORTAL_PROXY_URL=' ')
        self.assertIsNone(proxy)
        self.assertEqual(
            lines[0], 'Portal requests as safari_ios, directly (PORTAL_PROXY_URL is not set)'
        )

    def test_the_address_is_in_no_line_of_the_log(self):
        for variables in ({}, {'GITHUB_ACTIONS': 'true'}, {'PORTAL_USE_PROXY': '1'}):
            for line in self.client(**variables)[1]:
                for secret in (self.ADDRESS, 's3cret', 'proxy.example', 'user:'):
                    self.assertNotIn(secret, line)

    def failed_request(self, **variables: str) -> tuple[str, list[str]]:
        """The error and the log of one request to an address of this PC where nobody listens,
        so curl itself says how it went. Nothing leaves the PC."""
        with socket.socket() as closed:
            closed.bind(('127.0.0.1', 0))  # bound and not listening: a connection is refused
            port = closed.getsockname()[1]
            values = {name: value.format(port=port) for name, value in variables.items()}
            with (
                mock.patch.dict(os.environ, values, clear=True),
                mock.patch.object(portal_client, 'load_dotenv'),
                self.assertLogs(portal_client.logger, 'INFO') as logs,
                PortalClient('safari_ios') as portal,
                self.assertRaises(PortalError) as failed,
            ):
                portal.get(f'https://127.0.0.1:{port}/', lambda response: None, attempts=1)
        return str(failed.exception), [record.getMessage() for record in logs.records]

    def test_the_address_is_in_no_error_of_curl(self):
        error, lines = self.failed_request(
            PORTAL_USE_PROXY='1', PORTAL_PROXY_URL='http://user77:s3cret@127.0.0.1:{port}',
        )
        self.assertIn('over proxy <proxy>', error)
        for line in (error, *lines):
            for secret in ('user77', 's3cret', 'user77:s3cret@127.0.0.1'):
                self.assertNotIn(secret, line)

    def test_every_part_of_the_address_is_taken_out_of_a_text(self):
        with (
            mock.patch.dict(os.environ, {'PORTAL_USE_PROXY': '1', 'PORTAL_PROXY_URL': self.ADDRESS}),
            mock.patch.object(portal_client, 'load_dotenv'),
            PortalClient('safari_ios') as portal,
        ):
            for said, left in (
                (f'asked {self.ADDRESS} for it', 'asked <proxy> for it'),
                ('user:s3cret@proxy.example:8000 said no', '<proxy> said no'),
                ('no answer from PROXY.example:8000', 'no answer from <proxy>'),
                ('s3cret is wrong', '<proxy> is wrong'),
                ('(5) Could not resolve proxy: elsewhere', '(5) Could not resolve proxy: <proxy>'),
                ("(5) Unsupported proxy syntax in 'htt", '(5) the proxy address in '
                 'PORTAL_PROXY_URL cannot be read'),
            ):
                with self.subTest(said=said):
                    self.assertEqual(portal._scrub(said), left)

    def test_a_proxy_of_the_system_is_not_taken(self):
        # Curl reads these two by itself, and the log would go on saying "directly".
        for name in ('HTTPS_PROXY', 'ALL_PROXY'):
            with self.subTest(variable=name):
                error, lines = self.failed_request(
                    **{name: 'http://user77:s3cret@127.0.0.1:{port}'}
                )
                self.assertIn('Could not connect to server', error)
                self.assertNotIn('proxy', error)
                self.assertIn('directly', lines[0])

    def test_attempts_counts_every_request_whatever_came_of_it(self):
        answers = iter([
            SimpleNamespace(status_code=200, text='Verifica que eres humano'),
            SimpleNamespace(status_code=403, text=''),
            SimpleNamespace(status_code=200, text='the page'),
        ])

        def get(url: str, **options: object) -> SimpleNamespace:
            answer = next(answers)
            answer.url, answer.headers, answer.content = url, {}, answer.text.encode()
            return answer

        def read(response: SimpleNamespace) -> str:
            if response.text != 'the page':
                raise ValueError('not the page of the listing')
            return response.text

        session = SimpleNamespace(get=get, close=lambda: None)
        with (
            mock.patch.dict(os.environ),
            mock.patch.object(portal_client, 'load_dotenv'),
            mock.patch.object(PortalClient, '_open', return_value=session),
            mock.patch.object(portal_client.time, 'sleep'),
        ):
            os.environ.pop('GITHUB_ACTIONS', None)
            os.environ.pop('PORTAL_USE_PROXY', None)
            with PortalClient('safari_ios') as portal:
                self.assertEqual(portal.attempts, 0)
                address = 'https://www.portalinmobiliario.com/MLC-1'
                self.assertEqual(portal.get(address, read), 'the page')
                self.assertEqual(portal.attempts, 3)
                session.get = lambda url, **options: SimpleNamespace(status_code=404)
                with self.assertRaises(PortalGone):
                    portal.get(address, read)
                self.assertEqual(portal.attempts, 4)
                with self.assertRaises(AttributeError):
                    portal.attempts = 0


if __name__ == '__main__':
    unittest.main()

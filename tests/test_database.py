"""The tables of database.py and what the daily sync writes, checked without a database.

    python -m unittest discover -s tests
"""
import logging
import re
import unittest
from datetime import datetime
from unittest import mock

import pandas as pd
from sqlalchemy import Table
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.schema import CreateTable

from portal_inmobiliario import database
from portal_inmobiliario.database import (
    DATA_COLUMNS, listing_kinds, metadata, properties, property_history, property_pages,
    sync_properties,
)
from portal_inmobiliario.scraper import clean_listings

# What the sync writes from a search result. property_history and the upsert are built from this
# list, and create_missing_tables never alters a table: a column that joined it would be
# expected in a history table that does not have it, and the first statement of the daily sync
# would fail.
SYNCED_COLUMNS = [
    'id', 'title', 'price', 'currency', 'url', 'lat', 'lon', 'hash', 'bedrooms', 'bathrooms',
    'useful_area_m2', 'total_area_m2', 'attributes', 'furnished',
]


def ddl(table: Table) -> str:
    """The CREATE TABLE statement PostgreSQL would receive, on one line."""
    statement = str(CreateTable(table).compile(dialect=postgresql.dialect()))
    return ' '.join(statement.split())


class SyncedColumnsTest(unittest.TestCase):
    def test_data_columns_are_the_fourteen_of_the_search(self):
        self.assertEqual(DATA_COLUMNS, SYNCED_COLUMNS)

    def test_history_has_those_columns_and_no_other(self):
        self.assertEqual(
            [column.name for column in property_history.columns],
            ['property_id', 'version', *SYNCED_COLUMNS[1:]],
        )

    def test_insert_of_the_sync_names_no_other_column(self):
        # sync_properties sends DATA_COLUMNS and inserted_at. A column with a default of
        # SQLAlchemy's would join the statement by itself.
        sent = [*SYNCED_COLUMNS, 'inserted_at']
        statement = str(insert(properties).compile(dialect=postgresql.dialect(), column_keys=sent))
        named = re.match(r'INSERT INTO property_data \((.*?)\) VALUES', statement).group(1)
        self.assertCountEqual(named.split(', '), sent)


def a_search(*listing_ids: str) -> pd.DataFrame:
    """What the search gives for `listing_ids`, as the portal writes a card."""
    return pd.DataFrame([{
        'metadata': {
            'id': listing_id, 'url': f'portalinmobiliario.com/{listing_id}-departamento-_JM',
            'latitude': '-33.40123456789', 'longitude': '-70.56789012345',
        },
        'furnished': False,
        'components': [
            {'type': 'title', 'title': {'text': 'Depto 3d &#43; servicio'}},
            {'type': 'price', 'price': {'current_price': {'value': 45.5, 'currency': 'CLF'}}},
            {'type': 'attributes_list', 'attributes_list': {
                'texts': ['3 dormitorios', '2 baños', '1.070,5 m² útiles']}},
        ],
    } for listing_id in listing_ids])


class SyncTest(unittest.TestCase):
    """sync_properties itself, on a connection that keeps what it is sent."""

    AT = datetime(2026, 12, 13, 6, 12)

    def sync(self, *listing_ids: str, active: int) -> tuple[list[str], list[dict]]:
        """The statements a sync of `listing_ids` sends where `active` are listed, each on one
        line and as PostgreSQL would receive it, and the rows it writes."""
        conn = mock.MagicMock()
        conn.execute.return_value.scalar_one.return_value = active
        conn.execute.return_value.rowcount = 0
        handler = logging.NullHandler()  # or its warnings would be printed among the results
        database.logger.addHandler(handler)
        self.addCleanup(database.logger.removeHandler, handler)
        sync_properties(conn, clean_listings(a_search(*listing_ids)), self.AT)
        statements, rows = [], []
        for call in conn.execute.call_args_list:
            statement, *values = call.args
            names = list(values[0][0]) if values else None
            if values:
                rows = values[0]
            statements.append(' '.join(str(
                statement.compile(dialect=postgresql.dialect(), column_keys=names)
            ).split()))
        return statements, rows

    def test_it_writes_the_columns_of_the_search_and_no_other(self):
        statements, rows = self.sync('MLC1', 'MLC2', active=2)
        (upsert,) = [text for text in statements if text.startswith('INSERT INTO property_data')]
        inserted, updated = re.fullmatch(
            r'INSERT INTO property_data \((.*?)\) VALUES .* DO UPDATE SET (.*) WHERE '
            r'property_data\.hash IS DISTINCT FROM excluded\.hash RETURNING .*', upsert,
        ).groups()
        # The kind, the cover, the dates and the fee of a listing are not the search's to write.
        self.assertCountEqual(inserted.split(', '), [*SYNCED_COLUMNS, 'inserted_at'])
        self.assertCountEqual(
            re.findall(r'(\w+) = ', updated), [*SYNCED_COLUMNS[1:], 'updated_at']
        )
        self.assertEqual([row['id'] for row in rows], ['MLC1', 'MLC2'])
        self.assertEqual({row['inserted_at'] for row in rows}, {self.AT})

    def test_a_search_that_gives_less_than_half_ends_no_listing(self):
        for active, ends in ((4, True), (5, False)):
            with self.subTest(active=active):
                statements, _ = self.sync('MLC1', 'MLC2', active=active)
                ended = [text for text in statements if 'id NOT IN' in text]
                self.assertEqual(len(ended), int(ends))

    def test_the_hash_of_a_listing_does_not_change(self):
        # Another hash for the same content would write a version of every listing.
        _, (row,) = self.sync('MLC1', active=1)
        self.assertEqual(
            row['hash'], '4fd9cd44d135c41e9ceecb69884c2a3eed40367dd9496b275ad714209b83afe9'
        )
        self.assertEqual(
            {name: row[name] for name in SYNCED_COLUMNS if name != 'hash'},
            {
                'id': 'MLC1', 'title': 'Depto 3d + servicio', 'price': 45.5, 'currency': 'CLF',
                'url': 'https://portalinmobiliario.com/MLC1-departamento-_JM',
                'lat': -33.401235, 'lon': -70.56789, 'bedrooms': 3, 'bathrooms': 2,
                'useful_area_m2': 1070.5, 'total_area_m2': None,
                'attributes': ['3 dormitorios', '2 baños', '1.070,5 m² útiles'],
                'furnished': False,
            },
        )


class KindAndCoverTest(unittest.TestCase):
    def test_kind_is_required_and_has_no_default(self):
        for name in ('operation', 'property_type'):
            with self.subTest(column=name):
                column = properties.c[name]
                self.assertFalse(column.nullable)
                self.assertIsNone(column.default)
                self.assertIsNone(column.server_default)

    def test_cover_id_may_be_missing(self):
        self.assertTrue(properties.c.cover_id.nullable)
        self.assertIsNone(properties.c.cover_id.server_default)

    def test_ddl_of_property_data(self):
        statement = ddl(properties)
        for part in (
            'operation TEXT NOT NULL,',
            'property_type TEXT NOT NULL,',
            'cover_id TEXT,',
            # The names PostgreSQL gives the checks that migration 010 writes inline.
            "CONSTRAINT property_data_operation_check CHECK (operation in ('rent', 'sale'))",
            'CONSTRAINT property_data_property_type_check '
            "CHECK (property_type in ('apartment', 'house'))",
        ):
            with self.subTest(part=part):
                self.assertIn(part, statement)


class ListingKindsTest(unittest.TestCase):
    def test_is_created_with_the_other_tables(self):
        self.assertIs(metadata.tables['listing_kinds'], listing_kinds)

    def test_ddl(self):
        self.assertEqual(
            ddl(listing_kinds),
            'CREATE TABLE listing_kinds ( operation TEXT NOT NULL, property_type TEXT NOT NULL, '
            'first_day DATE NOT NULL, PRIMARY KEY (operation, property_type) )',
        )


class PropertyPagesTest(unittest.TestCase):
    def test_is_created_with_the_other_tables(self):
        self.assertIs(metadata.tables['property_pages'], property_pages)

    def test_columns(self):
        self.assertEqual(
            [column.name for column in property_pages.columns],
            ['property_id', 'checked_at', 'status', 'attempts', 'picture_ids', 'cover_at_read',
             'specs'],
        )

    def test_ddl(self):
        statement = ddl(property_pages)
        for part in (
            'property_id TEXT NOT NULL,',
            'checked_at TIMESTAMP WITHOUT TIME ZONE NOT NULL,',
            'status TEXT NOT NULL,',
            'attempts INTEGER DEFAULT 0 NOT NULL,',
            "picture_ids TEXT[] DEFAULT '{}' NOT NULL,",
            'cover_at_read TEXT,',
            'specs JSONB,',
            'PRIMARY KEY (property_id),',
            "CONSTRAINT property_pages_status_check CHECK (status in ('read', 'gone', 'failed'))",
            'FOREIGN KEY(property_id) REFERENCES property_data (id) ON DELETE CASCADE',
        ):
            with self.subTest(part=part):
                self.assertIn(part, statement)


if __name__ == '__main__':
    unittest.main()

"""The tables of database.py and what the daily sync writes, checked without a database.

    python -m unittest discover -s tests
"""
import logging
import re
import unittest
from datetime import date, datetime
from types import SimpleNamespace

import pandas as pd
from cards import COVER, a_card
from sqlalchemy import Table
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable

from portal_inmobiliario import database
from portal_inmobiliario.database import (
    DATA_COLUMNS, SyncResult, changed_content, listing_kinds, metadata, move_kinds, properties,
    property_history, property_pages, searched_kinds, sync_properties,
)
from portal_inmobiliario.kinds import KINDS, Kind
from portal_inmobiliario.scraper import Found, clean_listings

RENT_APARTMENT, RENT_HOUSE, SALE_HOUSE, SALE_APARTMENT = KINDS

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


def a_found(
    *listing_ids: str, wrapped: tuple[str, ...] = (), declared: int | None = None
) -> Found:
    """What a search gives for `listing_ids`, and for `wrapped`, which came inside a group."""
    cards = pd.DataFrame(
        [a_card(listing_id) for listing_id in listing_ids],
        columns=['metadata', 'components', 'pictures'],
    )
    cards['furnished'] = False
    seen = len(listing_ids) + len(wrapped)
    return Found(cards, set(wrapped), seen if declared is None else declared, pages=2)


def stored(listing_id: str, kind: Kind = RENT_APARTMENT, cover_id: str | None = COVER):
    """A row of property_data, as the sync reads it."""
    return SimpleNamespace(
        id=listing_id, operation=kind.operation, property_type=kind.property_type,
        cover_id=cover_id,
    )


class FakeRows(list):
    def scalars(self) -> list:
        return list(self)

    def scalar_one(self) -> object:
        (value,) = self
        return value

    def mappings(self) -> list:
        return list(self)


class FakeConnection:
    """A connection that keeps what it is sent and answers from what the test says is stored.

    `stored` are the rows of the listings the search gave, `before` how many of the kind the last
    syncs saw, and `new` the ids the upsert inserts and `changed` those it updates."""

    def __init__(
        self, stored: tuple = (), before: int = 0, new: tuple = (), changed: tuple = (),
        loaded: tuple = (RENT_APARTMENT,), default: bool = False, ended: tuple = (),
    ):
        self.answers = (
            ('SELECT property_data.id, property_data.operation, ', stored),
            ('select operation, property_type from listing_kinds',
             [(kind.operation, kind.property_type) for kind in loaded]),
            ('select column_default is not null', [default]),
            ('SELECT count(*) AS count_1 FROM property_data', [before]),
            ('INSERT INTO property_data ',
             [(i, True) for i in new] + [(i, False) for i in changed]),
            ('UPDATE property_data SET delisted_at=\'', ended),
        )
        self.sent: list[str] = []
        self.rows: list[dict] = []  # what went next to the upsert

    def execute(self, statement: object, rows: list[dict] | None = None) -> FakeRows:
        options = {'column_keys': list(rows[0])} if rows else {
            'compile_kwargs': {'literal_binds': True}}
        sent = ' '.join(str(statement.compile(dialect=postgresql.dialect(), **options)).split())
        self.sent.append(sent)
        self.rows += rows or []
        answer = FakeRows(next(
            (found for start, found in self.answers if sent.startswith(start)), ()
        ))
        answer.rowcount = 0
        return answer

    def starting(self, start: str) -> list[str]:
        return [sent for sent in self.sent if sent.startswith(start)]


class SyncCase(unittest.TestCase):
    AT = datetime(2026, 12, 13, 6, 12)
    WHERE_KIND = (
        "WHERE property_data.operation = 'rent' AND property_data.property_type = 'apartment'"
    )

    def sync(
        self, found: Found, conn: FakeConnection, kind: Kind = RENT_APARTMENT
    ) -> SyncResult:
        with self.assertLogs(database.logger, 'INFO') as logs:
            result = sync_properties(
                conn, clean_listings(found.cards, kind), found, self.AT, kind
            )
        self.lines = [record.getMessage() for record in logs.records]
        return result


class SyncTest(SyncCase):
    """sync_properties itself, on a connection that keeps what it is sent."""

    def test_the_upsert_writes_the_search_and_leaves_the_kind_and_the_cover_of_a_stored_one(self):
        conn = FakeConnection(before=2)
        self.sync(a_found('MLC1', 'MLC2'), conn)
        (upsert,) = conn.starting('INSERT INTO property_data ')
        inserted, updated = re.fullmatch(
            r'INSERT INTO property_data \((.*?)\) VALUES .* DO UPDATE SET (.*) WHERE '
            r'property_data\.hash IS DISTINCT FROM excluded\.hash RETURNING .*', upsert,
        ).groups()
        # The dates and the fee of a listing are not the search's to write.
        self.assertCountEqual(
            inserted.split(', '),
            [*SYNCED_COLUMNS, 'inserted_at', 'operation', 'property_type', 'cover_id'],
        )
        self.assertCountEqual(
            re.findall(r'(\w+) = ', updated), [*SYNCED_COLUMNS[1:], 'updated_at']
        )
        self.assertEqual([row['id'] for row in conn.rows], ['MLC1', 'MLC2'])
        self.assertEqual(
            {(row['inserted_at'], row['operation'], row['property_type'], row['cover_id'])
             for row in conn.rows},
            {(self.AT, 'rent', 'apartment', COVER)},
        )

    def test_the_hash_that_is_written_is_the_one_of_the_content(self):
        conn = FakeConnection(before=1)
        self.sync(a_found('MLC1'), conn)
        (row,) = conn.rows
        self.assertEqual(
            row['hash'], '4fd9cd44d135c41e9ceecb69884c2a3eed40367dd9496b275ad714209b83afe9'
        )
        # A missing value is None, not a NaN, and a number is no type of numpy's.
        self.assertIsNone(row['total_area_m2'])
        self.assertEqual({type(row[name]) for name in ('price', 'bedrooms', 'furnished')},
                         {float, int, bool})

    def test_the_statements_in_their_order(self):
        conn = FakeConnection(
            stored=(stored('MLC1', cover_id='1-MLC2_3'),), before=2, new=('MLC2',),
        )
        self.sync(a_found('MLC1', 'MLC2', wrapped=('MLC3',)), conn)
        seen = "property_data.id = ANY (ARRAY[%s])"
        starts = [
            'SELECT property_data.id, property_data.operation, property_data.property_type, ',
            'select operation, property_type from listing_kinds',
            'INSERT INTO property_history ',
            'SELECT count(*) AS count_1 FROM property_data ' + self.WHERE_KIND
            + ' AND property_data.delisted_at IS NULL AND property_data.last_seen_at IN (SELECT '
            'anon_1.last_seen_at FROM (SELECT DISTINCT property_data.last_seen_at AS last_seen_at '
            'FROM property_data ' + self.WHERE_KIND + ' AND property_data.delisted_at IS NULL '
            'ORDER BY property_data.last_seen_at DESC LIMIT 2) AS anon_1)',
            'INSERT INTO property_data ',
            'UPDATE property_data SET delisted_at=NULL ' + self.WHERE_KIND + ' AND '
            + seen[:26],
            "UPDATE property_data SET last_seen_at='2026-12-13 06:12:00' " + self.WHERE_KIND
            + ' AND ' + seen[:26],
            'UPDATE property_data SET cover_id=anon_1.cover_id FROM unnest(',
            "UPDATE property_data SET delisted_at='2026-12-13 06:12:00' " + self.WHERE_KIND
            + ' AND property_data.delisted_at IS NULL AND property_data.id != ALL (',
            "INSERT INTO listing_kinds (operation, property_type, first_day) VALUES ('rent', "
            "'apartment', '2026-12-13') ON CONFLICT DO NOTHING",
            'INSERT INTO property_history ',
        ]
        self.assertEqual(len(conn.sent), len(starts), conn.sent)
        for sent, start in zip(conn.sent, starts, strict=True):
            self.assertTrue(sent.startswith(start), f'{sent}\nis not\n{start}')
        # A listing that ended and is seen again is listed again, and no other.
        self.assertTrue(conn.sent[5].endswith(
            ') AND property_data.delisted_at IS NOT NULL RETURNING property_data.id'
        ), conn.sent[5])
        # A version is written when the history does not have that one, not when the listing has
        # none there.
        for sent in (conn.sent[2], conn.sent[10]):
            self.assertTrue(sent.endswith(
                'WHERE NOT (EXISTS (SELECT * FROM property_history WHERE '
                'property_history.property_id = property_data.id AND property_history.version = '
                'coalesce(property_data.updated_at, property_data.inserted_at)))'
            ), sent)
        # The one that came inside a group was seen: it is not ended, and nothing else of it
        # is written.
        for sent in (conn.sent[6], conn.sent[8]):
            for listing_id in ('MLC1', 'MLC2', 'MLC3'):
                self.assertIn(f"'{listing_id}'", sent)
        self.assertEqual([row['id'] for row in conn.rows], ['MLC1', 'MLC2'])

    def test_what_it_returns_and_says(self):
        conn = FakeConnection(
            stored=(stored('MLC1'), stored('MLC2', cover_id='1-MLC2_3'), stored('MLC9')),
            before=3, new=('MLC3',), changed=('MLC2',), ended=('MLC7', 'MLC8'),
        )
        result = self.sync(
            a_found('MLC1', 'MLC2', 'MLC3', wrapped=('MLC9', 'MLC10'), declared=6), conn
        )
        self.assertEqual((result.inserted, result.updated, result.unchanged),
                         (['MLC3'], ['MLC2'], 1))
        self.assertEqual(result.delisted, ['MLC7', 'MLC8'])
        self.assertEqual(result.seen, {'MLC1', 'MLC2', 'MLC3', 'MLC9', 'MLC10'})
        self.assertEqual((result.of_another_kind, result.incomplete), ({}, ''))
        self.assertEqual(self.lines, [
            'rent-apartment: 6 declared, 5 seen (2 only wrapped, 1 of them not stored), 2 search '
            'pages; 1 inserted, 1 updated, 1 unchanged, 2 ended, 0 reappeared, 0 of another '
            'kind; 1 covers changed, 0 versions recorded',
        ])

    def test_a_cover_is_written_where_the_card_has_another(self):
        conn = FakeConnection(before=3, stored=(
            stored('MLC1'), stored('MLC2', cover_id='1-MLC2_3'), stored('MLC3', cover_id=None),
        ))
        result = self.sync(a_found('MLC1', 'MLC2', 'MLC3'), conn)
        (update,) = conn.starting('UPDATE property_data SET cover_id')
        self.assertEqual(
            update,
            "UPDATE property_data SET cover_id=anon_1.cover_id FROM unnest(ARRAY['MLC2', "
            f"'MLC3'], ARRAY['{COVER}', '{COVER}']) AS anon_1(id, cover_id) "
            'WHERE property_data.id = anon_1.id',
        )
        # The one that had none is filled in: it did not change.
        self.assertEqual(result.covers_changed, 1)

    def test_a_card_without_a_cover_leaves_the_stored_one(self):
        found = a_found('MLC1')
        found.cards['pictures'] = None
        conn = FakeConnection(before=1, stored=(stored('MLC1'),))
        self.sync(found, conn)
        self.assertEqual(conn.starting('UPDATE property_data SET cover_id'), [])

    def test_a_search_that_gave_nothing_is_an_error(self):
        listings = clean_listings(a_found('MLC1').cards, RENT_APARTMENT).iloc[:0]
        conn = FakeConnection(before=5)
        with self.assertRaisesRegex(RuntimeError, 'gave no listing'):
            sync_properties(conn, listings, a_found(), self.AT, RENT_APARTMENT)
        self.assertEqual(conn.sent, [])


class IncompleteTest(SyncCase):
    """When a search missed too many listings, what it gave is stored and none is ended."""

    def assert_ends_none(self, found: Found, before: int, reason: str) -> None:
        conn = FakeConnection(before=before)
        result = self.sync(found, conn)
        self.assertEqual(result.incomplete, reason)
        self.assertEqual(conn.starting("UPDATE property_data SET delisted_at='"), [])
        self.assertEqual(len(conn.starting('INSERT INTO property_data ')), 1)
        self.assertEqual(len(conn.starting('UPDATE property_data SET last_seen_at')), 1)
        self.assertIn(f'rent-apartment: no listing was ended, because {reason}', self.lines)

    def test_a_search_that_came_short_of_what_the_portal_declares(self):
        ids = [f'MLC{n}' for n in range(90)]
        self.assert_ends_none(
            a_found(*ids, declared=96), 90,
            'the search gave 90 listings where the portal declares 96',
        )

    def test_a_search_that_gave_less_than_nine_in_ten_of_the_last_ones(self):
        ids = [f'MLC{n}' for n in range(90)]
        self.assert_ends_none(
            a_found(*ids), 101, 'the search gave 90 listings and the last ones 101'
        )
        # At nine in ten it ends those it did not see.
        conn = FakeConnection(before=100, ended=('MLC99',))
        self.assertEqual(self.sync(a_found(*ids), conn).delisted, ['MLC99'])


class AnotherKindTest(SyncCase):
    def test_a_few_of_another_kind_are_left_out_of_everything_and_returned(self):
        conn = FakeConnection(before=2, stored=(
            stored('MLC1'), stored('MLC2', SALE_HOUSE), stored('MLC3', SALE_HOUSE),
        ))
        result = self.sync(a_found('MLC1', 'MLC2', wrapped=('MLC3',)), conn)
        self.assertEqual([row['id'] for row in conn.rows], ['MLC1'])
        self.assertEqual(result.seen, {'MLC1'})
        # One that came inside a group is not enough to move it.
        self.assertEqual(result.of_another_kind, {'MLC2': SALE_HOUSE})
        for sent in conn.sent[1:]:
            self.assertNotIn('MLC2', sent)
            self.assertNotIn('MLC3', sent)
        self.assertIn('2 of another kind', self.lines[0])

    def test_more_mean_the_portal_answered_another_search(self):
        for total, others, refused in ((100, 5, False), (100, 6, True), (700, 7, False),
                                       (700, 8, True)):
            with self.subTest(total=total, others=others):
                ids = [f'MLC{n}' for n in range(total)]
                conn = FakeConnection(
                    before=1, stored=tuple(stored(i, SALE_HOUSE) for i in ids[:others])
                )
                if not refused:
                    self.sync(a_found(*ids), conn)
                    continue
                with self.assertRaisesRegex(RuntimeError, 'answered another search'):
                    sync_properties(
                        conn, clean_listings(a_found(*ids).cards, RENT_APARTMENT),
                        a_found(*ids), self.AT, RENT_APARTMENT,
                    )
                self.assertEqual(len(conn.sent), 1)  # it only read


class FirstSearchTest(SyncCase):
    def test_a_first_search_names_its_kind_and_its_day(self):
        conn = FakeConnection(new=('MLC1',))
        self.sync(a_found('MLC1'), conn, SALE_HOUSE)
        (written,) = conn.starting('INSERT INTO listing_kinds')
        self.assertIn("VALUES ('sale', 'house', '2026-12-13')", written)
        self.assertEqual((conn.rows[0]['operation'], conn.rows[0]['property_type']),
                         ('sale', 'house'))

    def refused(self, found: Found, conn: FakeConnection, reason: str) -> None:
        with self.assertRaisesRegex(RuntimeError, reason):
            sync_properties(
                conn, clean_listings(found.cards, SALE_HOUSE), found, self.AT, SALE_HOUSE
            )
        self.assertEqual([sent for sent in conn.sent if not sent.lower().startswith('select')], [])

    def test_a_short_one_is_refused(self):
        self.refused(a_found('MLC1', declared=10), FakeConnection(), 'has to be whole')

    def test_one_before_migration_011_is_refused(self):
        conn = FakeConnection(default=True)
        self.refused(a_found('MLC1'), conn, 'migration 011')
        (question,) = conn.starting('select column_default is not null')
        self.assertIn("table_name = 'property_data' and column_name = 'operation'", question)

    def test_a_loaded_kind_is_not_asked_about_the_default(self):
        conn = FakeConnection(before=1, default=True)
        self.sync(a_found('MLC1'), conn)
        self.assertEqual(conn.starting('select column_default'), [])


class MoveKindsTest(unittest.TestCase):
    AT = datetime(2026, 12, 13, 6, 12)

    def move(self, own: SyncResult | None) -> tuple[list[str], list[str]]:
        """MLC1 is stored as a house for sale and came as one for rent; `own` is the sync of
        the houses for sale."""
        synced = {RENT_HOUSE: SyncResult(of_another_kind={'MLC1': SALE_HOUSE})}
        if own:
            synced[SALE_HOUSE] = own
        conn = FakeConnection()
        handler = logging.NullHandler()
        database.logger.addHandler(handler)
        self.addCleanup(database.logger.removeHandler, handler)
        return move_kinds(conn, synced, self.AT), conn.sent

    def test_a_listing_its_own_search_did_not_give_changes_kind(self):
        moved, sent = self.move(SyncResult(seen={'MLC2'}))
        self.assertEqual(moved, ['MLC1'])
        self.assertEqual(sent, [
            "UPDATE property_data SET last_seen_at='2026-12-13 06:12:00', delisted_at=NULL, "
            "operation='rent', property_type='house' WHERE property_data.id = 'MLC1'",
        ])

    def test_it_stays_while_its_own_search_gives_it_was_not_complete_or_did_not_run(self):
        for own in (SyncResult(seen={'MLC1'}), SyncResult(incomplete='short'), None):
            with self.subTest(own=own):
                self.assertEqual(self.move(own), ([], []))


class ChangedContentTest(unittest.TestCase):
    def changed(self, **values: object) -> dict[str, list[str]]:
        listings = clean_listings(a_found('MLC1', 'MLC2').cards, RENT_APARTMENT)
        (row, same) = database._records(listings)
        row = {name: row[name] for name in DATA_COLUMNS} | values
        conn = FakeConnection()
        conn.answers = (('SELECT property_data.id, property_data.title', [row, same]),)
        return changed_content(conn, listings)

    def test_the_columns_that_differ(self):
        self.assertEqual(
            self.changed(hash='x', price=40.0, bedrooms=2), {'MLC1': ['price', 'bedrooms']}
        )
        self.assertEqual(self.changed(), {})

    def test_a_hash_computed_in_another_way_has_no_column(self):
        self.assertEqual(self.changed(hash='x'), {'MLC1': []})


class SearchedKindsTest(unittest.TestCase):
    def test_the_kinds_searched_since_then_in_the_order_of_a_run(self):
        conn = FakeConnection()
        conn.answers = (('SELECT property_data.operation', [('sale', 'house'), ('rent', 'house')]),)
        self.assertEqual(searched_kinds(conn, datetime(2026, 12, 13, 14, 30)), [RENT_HOUSE, SALE_HOUSE])
        self.assertTrue(conn.sent[0].endswith(
            'GROUP BY property_data.operation, property_data.property_type HAVING '
            "max(property_data.last_seen_at) >= '2026-12-13 14:30:00'"
        ))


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

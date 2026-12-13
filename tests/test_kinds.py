"""The kinds of listing (kinds.py), checked without a database.

    python -m unittest discover -s tests
"""
import unittest

from portal_inmobiliario.database import listing_kinds
from portal_inmobiliario.kinds import KINDS, Kind, loaded_kinds, parse_kinds

SLUGS = ['rent-apartment', 'rent-house', 'sale-house', 'sale-apartment']


class FakeConnection:
    """A connection that answers every statement with `rows` and keeps what it was asked."""

    def __init__(self, rows: list[tuple[str, str]]):
        self.rows = rows
        self.statements: list[str] = []

    def execute(self, statement) -> list[tuple[str, str]]:
        self.statements.append(str(statement))
        return self.rows


class KindTest(unittest.TestCase):
    def test_the_four_kinds_in_the_order_of_a_run(self):
        self.assertEqual([kind.slug for kind in KINDS], SLUGS)

    def test_api_url_is_the_address_of_the_search(self):
        self.assertEqual(
            [kind.api_url for kind in KINDS],
            [
                'https://www.portalinmobiliario.com/api/arriendo/departamento/',
                'https://www.portalinmobiliario.com/api/arriendo/casa/',
                'https://www.portalinmobiliario.com/api/venta/casa/',
                'https://www.portalinmobiliario.com/api/venta/departamento/',
            ],
        )

    def test_only_rents_have_a_furnished_search(self):
        self.assertEqual([kind.furnished_search for kind in KINDS], [True, True, False, False])

    def test_a_kind_is_its_two_words(self):
        # Kinds are looked up in sets and compared with the rows of listing_kinds.
        self.assertEqual(Kind('sale', 'house'), KINDS[2])
        self.assertEqual(len({Kind('rent', 'house'), Kind('rent', 'house')}), 1)


class ParseKindsTest(unittest.TestCase):
    def test_words_separated_by_spaces(self):
        self.assertEqual(
            parse_kinds(['rent-house', 'sale-house']),
            [Kind('rent', 'house'), Kind('sale', 'house')],
        )

    def test_one_word_with_commas_means_the_same(self):
        # Windows PowerShell passes `a,b` whole; other shells may split it.
        self.assertEqual(
            parse_kinds(['rent-house,sale-house']), parse_kinds(['rent-house', 'sale-house'])
        )
        self.assertEqual(
            parse_kinds(['rent-house,', 'sale-house , rent-apartment']),
            [Kind('rent', 'apartment'), Kind('rent', 'house'), Kind('sale', 'house')],
        )

    def test_the_order_of_a_run_and_each_kind_once(self):
        self.assertEqual(
            parse_kinds(['sale-apartment', 'rent-apartment', 'sale-apartment']),
            [Kind('rent', 'apartment'), Kind('sale', 'apartment')],
        )
        self.assertEqual(parse_kinds(SLUGS[::-1]), list(KINDS))

    def test_an_unknown_word_is_refused_naming_the_four(self):
        for words in (['rent-flat'], ['rent-house', 'houses'], ['rent'], ['Rent-House'],
                      ['rent-house,sale']):
            with self.subTest(words=words):
                with self.assertRaises(ValueError) as refused:
                    parse_kinds(words)
                for slug in SLUGS:
                    self.assertIn(slug, str(refused.exception))

    def test_the_refusal_names_the_unknown_word(self):
        with self.assertRaises(ValueError) as refused:
            parse_kinds(['rent-house', 'sale-flat'])
        self.assertIn('sale-flat', str(refused.exception))

    def test_no_kind_at_all_is_refused(self):
        for words in ([], [''], [','], [' , ']):
            with self.subTest(words=words):
                with self.assertRaises(ValueError) as refused:
                    parse_kinds(words)
                for slug in SLUGS:
                    self.assertIn(slug, str(refused.exception))


class LoadedKindsTest(unittest.TestCase):
    def test_the_rows_of_listing_kinds_in_the_order_of_a_run(self):
        conn = FakeConnection([('sale', 'apartment'), ('rent', 'house'), ('rent', 'apartment')])
        self.assertEqual(
            loaded_kinds(conn),
            [Kind('rent', 'apartment'), Kind('rent', 'house'), Kind('sale', 'apartment')],
        )

    def test_no_row_no_kind(self):
        self.assertEqual(loaded_kinds(FakeConnection([])), [])

    def test_it_reads_the_two_columns_database_py_declares(self):
        conn = FakeConnection([])
        loaded_kinds(conn)
        self.assertEqual(conn.statements, ['select operation, property_type from listing_kinds'])
        self.assertEqual(listing_kinds.name, 'listing_kinds')
        self.assertLessEqual({'operation', 'property_type'}, set(listing_kinds.c.keys()))


if __name__ == '__main__':
    unittest.main()

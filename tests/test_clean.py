"""What the pipeline makes of the cards of a search (scraper.py).

    python -m unittest discover -s tests
"""
import unittest

import pandas as pd
from cards import COVER, a_card

from portal_inmobiliario.kinds import KINDS, Kind
from portal_inmobiliario.scraper import check_rectangle, clean_listings, parse_attributes

RENT_APARTMENT, RENT_HOUSE, SALE_HOUSE, SALE_APARTMENT = KINDS


def clean(*cards: dict, kind: Kind = RENT_APARTMENT, furnished: bool | None = False) -> list[dict]:
    raw = pd.DataFrame(cards, columns=['metadata', 'components', 'pictures'])
    raw['furnished'] = furnished
    rows = clean_listings(raw, kind).astype(object)
    return rows.where(rows.notna(), None).to_dict('records')


class CleanTest(unittest.TestCase):
    def test_a_rent(self):
        # The hash is the one the code before the kinds gave: another one for the same content
        # would write a version of every listing.
        (row,) = clean(a_card())
        self.assertEqual(row, {
            'id': 'MLC1', 'title': 'Depto 3d + servicio', 'price': 45.5, 'currency': 'CLF',
            'url': 'https://portalinmobiliario.com/MLC1-departamento-_JM',
            'lat': -33.401235, 'lon': -70.56789, 'bedrooms': 3, 'bathrooms': 2,
            'useful_area_m2': 1070.5, 'total_area_m2': None,
            'attributes': ['3 dormitorios', '2 baños', '1.070,5 m² útiles'],
            'furnished': False,
            'hash': '4fd9cd44d135c41e9ceecb69884c2a3eed40367dd9496b275ad714209b83afe9',
            'operation': 'rent', 'property_type': 'apartment', 'cover_id': COVER,
        })

    def test_the_kind_and_the_cover_are_not_content(self):
        hashes = {
            clean(a_card(cover=cover), kind=kind)[0]['hash']
            for cover in (COVER, '776757-MLA81360217425_122024', None)
            for kind in (RENT_APARTMENT, RENT_HOUSE)
        }
        self.assertEqual(len(hashes), 1)

    def test_a_house(self):
        (row,) = clean(a_card('MLC2', '4 dormitorios', '3 baños', '362 m² útiles'),
                       kind=RENT_HOUSE, furnished=True)
        self.assertEqual((row['operation'], row['property_type']), ('rent', 'house'))
        self.assertEqual((row['useful_area_m2'], row['total_area_m2']), (362.0, None))
        self.assertIs(row['furnished'], True)

    def test_a_sale_is_neither_furnished_nor_unfurnished(self):
        (row,) = clean(a_card(price=12500), kind=SALE_APARTMENT, furnished=None)
        self.assertEqual((row['operation'], row['property_type']), ('sale', 'apartment'))
        self.assertIsNone(row['furnished'])
        self.assertEqual(
            row['hash'], 'daf6f663d1fdb8b691a0a79af656baf71f5ffafe9fa380a9af33ffd00ba05367'
        )

    def test_a_cover_whose_letters_are_not_the_portal_s_own(self):
        (row,) = clean(a_card(cover='776757-MLA81360217425_122024'))
        self.assertEqual(row['cover_id'], '776757-MLA81360217425_122024')

    def test_a_card_without_a_cover_the_app_could_ask_for(self):
        bare = a_card('MLC3')
        del bare['pictures']
        rows = clean(a_card(cover=None), a_card('MLC2', cover='https://elsewhere/1.webp'), bare)
        self.assertEqual([row['cover_id'] for row in rows], [None, None, None])


class AttributesTest(unittest.TestCase):
    def test_the_card_of_a_project(self):
        self.assertEqual(
            parse_attributes(['Estudio a 2 dormitorios', '1 a 2 baños', '23 - 56 m² útiles']),
            {'bedrooms': 0, 'bathrooms': 1, 'useful_area_m2': 23.0, 'total_area_m2': None},
        )
        self.assertEqual(parse_attributes(['1 a 3 dormitorios'])['bedrooms'], 1)

    def test_a_listing_that_names_its_study_keeps_its_bedrooms(self):
        self.assertEqual(parse_attributes(['3 dormitorios y estudio'])['bedrooms'], 3)

    def test_total_and_useful_area(self):
        self.assertEqual(
            parse_attributes(['1 dormitorio', 'Monoambiente', '54 m² totales']),
            {'bedrooms': 0, 'bathrooms': None, 'useful_area_m2': None, 'total_area_m2': 54.0},
        )


class RectangleTest(unittest.TestCase):
    LAT, LON = (-33.5, -33.3), (-70.7, -70.4)

    def check(self, inside: int, outside: int) -> None:
        check_rectangle(pd.DataFrame({
            'lat': [-33.4] * inside + [-30.0] * outside, 'lon': [-70.5] * (inside + outside),
        }), self.LAT, self.LON)

    def test_a_few_outside_are_let_through(self):
        self.check(inside=10, outside=5)
        self.check(inside=990, outside=10)

    def test_more_mean_the_area_was_not_applied(self):
        with self.assertRaisesRegex(RuntimeError, '6 of 16 listings lie outside'):
            self.check(inside=10, outside=6)
        with self.assertRaisesRegex(RuntimeError, '11 of 1000 listings lie outside'):
            self.check(inside=989, outside=11)

    def test_a_listing_without_coordinates_is_outside(self):
        nowhere = pd.DataFrame({'lat': [None] * 6, 'lon': [None] * 6}, dtype='float64')
        with self.assertRaisesRegex(RuntimeError, '6 of 6'):
            check_rectangle(nowhere, self.LAT, self.LON)


if __name__ == '__main__':
    unittest.main()

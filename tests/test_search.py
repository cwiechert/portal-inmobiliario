"""The search of one kind (scraper.py): which pages it asks for and what it takes from each.

    python -m unittest discover -s tests
"""
import re
import unittest
from types import SimpleNamespace
from unittest import mock

from cards import a_card

from portal_inmobiliario import scraper
from portal_inmobiliario.kinds import KINDS, Kind
from portal_inmobiliario.portal_client import PortalError
from portal_inmobiliario.scraper import (
    FURNISHED_FILTER, SEARCH_FILTERS, Found, SearchLimitError, _cards, search_kind,
)

RENT_APARTMENT, RENT_HOUSE, SALE_HOUSE, SALE_APARTMENT = KINDS
LAT, LON = (-33.5, -33.3), (-70.7, -70.4)


def a_page(total: int, *results: dict) -> dict:
    return {'melidata_track': {'event_data': {'total': total}}, 'results': list(results)}


def plain(listing_id: str, **values: object) -> dict:
    return {'id': 'POLYCARD', 'polycard': a_card(listing_id, **values)}


def wrapped(*listing_ids: str) -> dict:
    """A group of results: its cards have another title than their listings' own."""
    return {'id': 'GROUP_ITEMS_INTERVENTION', 'items': [
        {'polycard': a_card(listing_id, title='Proyecto en Las Condes')}
        for listing_id in listing_ids
    ]}


def ids(first: int, last: int) -> list[str]:
    return [f'MLC{n}' for n in range(first, last + 1)]


class FakePortal:
    """The search API over `listings`, the ids of each address it is asked with, in the order of
    their results. `answer` may put another page in the place of one: it gets the address, the
    start (None for a first page) and the ids of the search. An answer that `read` refuses is
    asked for again, as the client does."""

    def __init__(self, listings: list[str], furnished: list[str] = (), answer=None):
        self.listings, self.furnished, self.answer = listings, list(furnished), answer
        self.asked: list[str] = []
        self.attempts = 0

    def get(self, url: str, read: object, **options: object) -> dict:
        self.asked.append(url)
        assert options['attempts'] == 12
        for _ in range(options['attempts']):
            self.attempts += 1
            page = self.page(url)
            try:
                return read(SimpleNamespace(json=lambda page=page: page))
            except ValueError as error:
                problem = error
        raise PortalError(f'No usable answer from {url}; last: {problem}')

    def page(self, url: str) -> dict:
        found = self.furnished if FURNISHED_FILTER in url else self.listings
        start = re.search(r'_Desde_(\d+)', url)
        start = int(start.group(1)) if start else None
        page = self.answer(url, start, found) if self.answer else None
        if page is not None:
            return page
        return a_page(len(found), *map(plain, found[(start or 1) - 1:(start or 1) + 99]))

    def starts(self, furnished: bool = False) -> list[str | None]:
        """The start of each page asked for, in order."""
        return [
            match.group(1) if (match := re.search(r'_Desde_(\d+)', url)) else None
            for url in self.asked if (FURNISHED_FILTER in url) == furnished
        ]


class SearchCase(unittest.TestCase):
    def setUp(self):
        sleep = mock.patch.object(scraper.time, 'sleep')
        self.sleep = sleep.start()
        self.addCleanup(sleep.stop)

    def search(
        self, portal: FakePortal, kind: Kind = SALE_HOUSE, log_totals: bool = False
    ) -> tuple[Found, list[str]]:
        """What the search gives, and the lines it logs."""
        with self.assertLogs(scraper.logger, 'INFO') as logs:
            found = search_kind(portal, kind, SEARCH_FILTERS, LAT, LON, log_totals)
        return found, [record.getMessage() for record in logs.records]

    def found_ids(self, found: Found) -> list[str]:
        return [metadata['id'] for metadata in found.cards['metadata']]


class CardsTest(unittest.TestCase):
    def test_a_group_of_results_gives_ids_and_no_card(self):
        cards, inside = _cards(a_page(4, plain('MLC1'), wrapped('MLC2', 'MLC3'), plain('MLC4')))
        self.assertEqual(list(cards), ['MLC1', 'MLC4'])
        self.assertEqual(cards['MLC4'], a_card('MLC4'))
        self.assertEqual(inside, {'MLC2', 'MLC3'})

    def test_a_result_that_is_neither_is_left_out(self):
        page = a_page(1, {'id': 'INTERVENTION'}, {'id': 'X', 'items': [{'id': 'Y'}]})
        self.assertEqual(_cards(page), ({}, set()))


class PagingTest(SearchCase):
    def test_the_address_of_a_search(self):
        portal = FakePortal(ids(1, 3))
        self.search(portal, SALE_APARTMENT)
        area = '_item*location_lat:-33.5*-33.3,lon:-70.7*-70.4'
        base = 'https://www.portalinmobiliario.com/api/venta/departamento/'
        filters = '_DisplayType_M_PriceRange_900000CLP-0CLP_BEDROOMS_1-*'
        self.assertEqual(
            portal.asked, [base + filters + area, base + '_Desde_2' + filters + area]
        )
        self.assertEqual(self.sleep.call_args_list, [mock.call(1), mock.call(1)])

    def test_an_area_is_read_again_from_its_second_result(self):
        for results, starts in (
            (1, [None]), (2, [None, '2']), (101, [None, '2', '102']),
            (102, [None, '2', '102']), (201, [None, '2', '102', '202']),
            (202, [None, '2', '102', '202']),
        ):
            with self.subTest(results=results):
                portal = FakePortal(ids(1, results))
                found, _ = self.search(portal)
                self.assertEqual(portal.starts(), starts)
                self.assertCountEqual(self.found_ids(found), ids(1, results))
                self.assertEqual((found.declared, found.pages), (results, len(starts)))
                self.assertFalse(found.short)

    def test_a_search_without_results_fails(self):
        with self.assertRaisesRegex(RuntimeError, 'gave no listing'):
            self.search(FakePortal([]))

    def test_what_a_first_page_leaves_out_comes_from_the_others(self):
        # As measured on 2026-12-07: a first page with a group and with results missing.
        def answer(url, start, found):
            if start is None:
                return a_page(148, plain('MLC1'), wrapped('MLC3', 'MLC4'),
                              *map(plain, ids(8, 104)))
        found, lines = self.search(FakePortal(ids(1, 150), answer=answer))
        self.assertCountEqual(self.found_ids(found), ids(1, 150))
        self.assertEqual(found.wrapped_ids, set())
        self.assertEqual(found.declared, 150)  # the largest figure, not the first
        self.assertIn('150 declared, 150 listings; only on its first page: 1 plain, 0 wrapped',
                      lines[-1])

    def test_the_first_result_inside_a_group_is_seen_and_has_no_card(self):
        def answer(url, start, found):
            if start is None:
                return a_page(3, wrapped('MLC1', 'MLC2'), plain('MLC3'))
        found, lines = self.search(FakePortal(ids(1, 3), answer=answer))
        self.assertCountEqual(self.found_ids(found), ['MLC2', 'MLC3'])
        self.assertEqual(found.wrapped_ids, {'MLC1'})
        self.assertEqual(found.seen_ids, {'MLC1', 'MLC2', 'MLC3'})
        # The card of MLC2 is its own, not the one of the group.
        titles = [components[0]['title']['text'] for components in found.cards['components']]
        self.assertNotIn('Proyecto en Las Condes', titles)
        self.assertIn('only on its first page: 0 plain, 1 wrapped', lines[-1])

    def test_the_card_of_a_first_page_gives_way_to_the_one_of_another(self):
        def answer(url, start, found):
            if start is None:
                return a_page(2, plain('MLC1', title='first'), plain('MLC2', title='first'))
        found, _ = self.search(FakePortal(ids(1, 2), answer=answer))
        titles = {
            metadata['id']: components[0]['title']['text'] for metadata, components
            in zip(found.cards['metadata'], found.cards['components'], strict=True)
        }
        self.assertEqual(titles, {'MLC1': 'first', 'MLC2': 'Depto 3d &#43; servicio'})

    def test_the_largest_figure_says_how_far_to_read(self):
        # The first page says 99 and the second 205.
        def answer(url, start, found):
            if start is None:
                return a_page(99, *map(plain, found[:99]))
        found, _ = self.search(FakePortal(ids(1, 205), answer=answer))
        self.assertEqual((len(found.cards), found.declared), (205, 205))

    def test_a_lower_figure_later_does_not_end_the_reading(self):
        # The third page says 101 and is not full, and there are results after it.
        def answer(url, start, found):
            if start == 102:
                return a_page(101, *map(plain, found[101:200]))
        found, _ = self.search(FakePortal(ids(1, 205), answer=answer))
        self.assertEqual((len(found.cards), found.declared), (204, 205))

    def test_a_page_that_gives_less_than_its_total_is_asked_for_again(self):
        # 250 results: the pages at 102 and at 202 hold 100 and 49 of them.
        for start_cut, left, refused in (
            (102, 0, True), (102, 92, True), (102, 93, False), (202, 42, False), (202, 41, True),
        ):
            with self.subTest(start=start_cut, left=left):
                answers = []

                def answer(url, start, found):
                    if start == start_cut:
                        answers.append(start)
                        if len(answers) == 1:  # once, and then as it should be
                            return a_page(250, *map(plain, found[start - 1:start - 1 + left]))

                found, _ = self.search(FakePortal(ids(1, 250), answer=answer))
                self.assertEqual(len(answers), 2 if refused else 1)
                if refused:
                    self.assertEqual(len(found.cards), 250)

    def test_a_kind_whose_page_never_gives_what_it_says_fails(self):
        def answer(url, start, found):
            if start == 102:
                return a_page(250)
        portal = FakePortal(ids(1, 250), answer=answer)
        with self.assertRaisesRegex(PortalError, '0 results of the 100 due'):
            self.search(portal)
        self.assertEqual(portal.attempts, 2 + 12)

    def test_an_area_that_comes_short_is_read_once_more(self):
        # The page at 102 repeats the one at 2, as when the results come in another order, and
        # in the third case the second reading misses others: it is what both gave that counts.
        once, always = {1: 102}, {1: 102, 2: 102}
        for repeated, gave, short in (
            (once, 250, False), (always, 150, True), ({1: 102, 2: 202}, 250, False),
        ):
            with self.subTest(repeated=repeated):
                readings = []

                def answer(url, start, found):
                    if start is None:
                        readings.append(url)
                    if start and start == repeated.get(len(readings)):
                        return a_page(250, *map(plain, found[1:101][:251 - start]))

                portal = FakePortal(ids(1, 250), answer=answer)
                found, lines = self.search(portal)
                self.assertEqual(portal.starts(), [None, '2', '102', '202'] * 2)
                self.assertIn('An area of 250 gave 150, reading it again', lines)
                self.assertEqual((len(found.cards), found.declared, found.pages), (gave, 250, 8))
                self.assertIs(found.short, short)

    def test_a_full_page_is_followed_by_the_next_whatever_the_figure(self):
        def answer(url, start, found):
            first = (start or 1) - 1
            return a_page(99, *map(plain, found[first:first + 100]))
        portal = FakePortal(ids(1, 203), answer=answer)
        found, _ = self.search(portal)
        self.assertEqual(portal.starts(), [None, '2', '102', '202'])
        self.assertEqual((len(found.cards), found.declared), (203, 99))

    def test_the_totals_of_every_page_are_logged_when_asked(self):
        _, lines = self.search(FakePortal(ids(1, 150)), log_totals=True)
        self.assertEqual(lines[:3], [
            'From result 1: 150 declared, 100 plain, 0 wrapped',
            'From result 2: 150 declared, 100 plain, 0 wrapped',
            'From result 102: 150 declared, 49 plain, 0 wrapped',
        ])
        _, lines = self.search(FakePortal(ids(1, 150)))
        self.assertEqual(len(lines), 1)


class SplitTest(SearchCase):
    def test_an_area_with_too_many_results_is_read_in_halves(self):
        north = 'lat:-33.4*-33.3,lon:-70.7*-70.4'

        def answer(url, start, found):
            if 'lat:-33.5*-33.3,lon:-70.7*-70.4' in url:
                return a_page(1901, *map(plain, ids(1, 100)))
            # Their border is at -33.4, and MLC1000 is on it.
            half = ids(1, 1000) if north in url else ids(1000, 1901)
            first = (start or 1) - 1
            return a_page(len(half), *map(plain, half[first:first + 100]))

        portal = FakePortal([], answer=answer)
        with mock.patch.object(scraper, '_split', return_value=[
            ((-33.5, -33.4), LON), ((-33.4, -33.3), LON),
        ]):
            found, lines = self.search(portal)
        self.assertCountEqual(self.found_ids(found), ids(1, 1901))
        # Each half has a first page and those from its second result on: 11 and 11.
        self.assertEqual((found.declared, found.pages), (1902, 1 + 11 + 11))
        self.assertIn('1901 results in the area, splitting it', lines)
        self.assertFalse(found.short)

    def test_a_half_that_answers_with_nothing_makes_the_search_short(self):
        whole, south = 'lat:-33.5*-33.3,', 'lat:-33.5*-33.4,'

        def answer(url, start, found):
            if whole in url:
                return a_page(2000, *map(plain, ids(1, 100)))
            half = [] if south in url else ids(1, 1000)
            first = (start or 1) - 1
            return a_page(len(half), *map(plain, half[first:first + 100]))

        with mock.patch.object(scraper, '_split', return_value=[
            ((-33.5, -33.4), LON), ((-33.4, -33.3), LON),
        ]):
            found, _ = self.search(FakePortal([], answer=answer))
        self.assertEqual((len(found.seen_ids), found.declared), (1000, 2000))
        self.assertTrue(found.short)

    def test_the_halves_may_miss_what_a_search_may(self):
        # 2,000 declared by the area and 1,940 by its halves: 60 fewer, the 3%.
        def answer(url, start, found):
            whole, north = 'lat:-33.5*-33.3,' in url, '*-33.3,' in url
            if whole:
                return a_page(2000, *map(plain, ids(1, 100)))
            half = ids(1, 1000) if north else ids(1001, 1940)
            first = (start or 1) - 1
            return a_page(len(half), *map(plain, half[first:first + 100]))

        with mock.patch.object(scraper, '_split', return_value=[
            ((-33.5, -33.4), LON), ((-33.4, -33.3), LON),
        ]):
            found, _ = self.search(FakePortal([], answer=answer))
        self.assertEqual((len(found.seen_ids), found.declared), (1940, 2000))
        self.assertFalse(found.short)

    def test_so_does_one_that_is_small_for_the_search(self):
        # 11,400 listings in six areas of 1,900, and one more of 300 that answers with none: the
        # search may miss 351.
        tree = {  # an area, by its south border, and its halves
            0: (1, 2), 1: (3, 4), 2: (5, 6), 4: (7, 8), 6: (9, 10), 5: (11, 12),
        }
        sizes = {3: 1900, 7: 1900, 8: 1900, 9: 1900, 10: 1900, 11: 1900, 12: 300}

        def listings(area: int) -> list[str]:
            if area in tree:
                return [one for half in tree[area] for one in listings(half)]
            return [f'MLC{area}{n:04}' for n in range(sizes[area])]

        def answer(lost: int | None):
            def page(url, start, found):
                area = int(re.search(r'lat:(\d+)', url).group(1))
                here = [] if area == lost else listings(area)
                first = (start or 1) - 1
                return a_page(len(here), *map(plain, here[first:first + 100]))
            return page

        def halves(lat, lon):
            return [((half, half + 1), LON) for half in tree[lat[0]]]

        for lost, short in ((None, False), (12, True)):
            with self.subTest(lost=lost), mock.patch.object(scraper, '_split', halves), \
                    mock.patch(__name__ + '.LAT', (0, 1)):
                found, lines = self.search(FakePortal([], answer=answer(lost)))
                self.assertEqual(found.declared, 11700)
                self.assertEqual(len(found.seen_ids), 11400 if lost else 11700)
                self.assertIs(found.short, short)
                self.assertEqual('The halves of an area of 2200 gave 1900' in lines, short)

    def test_the_halves_of_an_area_are_the_area(self):
        for lat, lon, halves in (
            ((-34, -32), (-71, -70), [((-34, -33), (-71, -70)), ((-33, -32), (-71, -70))]),
            ((-34, -33), (-72, -70), [((-34, -33), (-72, -71)), ((-34, -33), (-71, -70))]),
        ):
            with self.subTest(lat=lat, lon=lon):
                self.assertCountEqual(scraper._split(lat, lon), halves)

    def test_1900_results_are_read_whole(self):
        portal = FakePortal(ids(1, 1900))
        found, _ = self.search(portal)
        self.assertEqual(len(found.cards), 1900)
        self.assertEqual(portal.starts()[-1], '1802')

    def test_no_page_past_the_limit_is_asked_for(self):
        # An area that declares 1,900 and goes on: the page at 1,802 comes full.
        def answer(url, start, found):
            whole = 'lat:-33.5*-33.3' in url
            half = found if whole else found[:1000] if '*-33.3' in url else found[1000:]
            first = (start or 1) - 1
            return a_page(
                min(len(half), 1900), *map(plain, half[first:first + 100])
            )
        portal = FakePortal(ids(1, 1990), answer=answer)
        with mock.patch.object(scraper, '_split', return_value=[
            ((-33.5, -33.4), LON), ((-33.4, -33.3), LON),
        ]):
            found, _ = self.search(portal)
        self.assertEqual(len(found.cards), 1990)
        self.assertEqual(max(int(start) for start in portal.starts() if start), 1802)

    def test_an_area_a_metre_wide_that_still_holds_too_many_ends_the_search(self):
        portal = FakePortal([], answer=lambda *asked: a_page(5000, plain('MLC1')))
        with self.assertRaisesRegex(RuntimeError, 'not applying the area'):
            self.search(portal)
        self.assertLess(len(portal.asked), 50)


class FurnishedTest(SearchCase):
    def test_a_rent_is_furnished_when_the_furnished_search_gave_it(self):
        # Plain or inside a group: MLC1 came only wrapped there.
        def answer(url, start, found):
            if FURNISHED_FILTER in url and start is None:
                return a_page(2, wrapped('MLC1'), plain('MLC3'))
            if FURNISHED_FILTER in url:
                return a_page(2, plain('MLC3'))
        portal = FakePortal(ids(1, 4), furnished=['MLC1', 'MLC3'], answer=answer)
        found, _ = self.search(portal, RENT_APARTMENT)
        furnished = dict(zip(self.found_ids(found), found.cards['furnished'], strict=True))
        self.assertEqual(
            furnished, {'MLC1': True, 'MLC2': False, 'MLC3': True, 'MLC4': False}
        )
        self.assertEqual(found.cards['furnished'].dtype, bool)
        self.assertEqual(found.pages, 4)
        self.assertEqual(found.declared, 4)  # the furnished ones are among them

    def test_the_furnished_search_is_the_same_one_with_its_filter(self):
        portal = FakePortal(ids(1, 4), furnished=['MLC1'])
        self.search(portal, RENT_HOUSE)
        filters = '_DisplayType_M_PriceRange_900000CLP-0CLP_BEDROOMS_1-*'
        area = '_item*location_lat:-33.5*-33.3,lon:-70.7*-70.4'
        base = 'https://www.portalinmobiliario.com/api/arriendo/casa/'
        self.assertEqual(portal.asked, [
            base + filters + area, base + '_Desde_2' + filters + area,
            base + filters + '_FURNISHED_242085' + area,
        ])

    def test_a_sale_has_no_furnished_search(self):
        portal = FakePortal(ids(1, 4))
        found, _ = self.search(portal, SALE_HOUSE)
        self.assertEqual(portal.starts(furnished=True), [])
        self.assertEqual(list(found.cards['furnished']), [None] * 4)

    def test_a_short_furnished_search_fails_the_kind(self):
        def answer(url, start, found):
            if FURNISHED_FILTER in url:
                return a_page(60, *map(plain, found))
        portal = FakePortal(ids(1, 99), furnished=ids(1, 54), answer=answer)
        with self.assertRaisesRegex(RuntimeError, 'furnished search came short: 54 .* 60'):
            self.search(portal, RENT_HOUSE)

    def test_a_furnished_search_that_gives_nothing_fails_the_kind(self):
        with self.assertRaisesRegex(RuntimeError, 'furnished search came short: 0 .* 0'):
            self.search(FakePortal(ids(1, 300)), RENT_APARTMENT)


class ShortTest(unittest.TestCase):
    def found(self, seen: int, declared: int, inside: int = 0) -> Found:
        cards = scraper.pd.DataFrame({'metadata': [{'id': n} for n in ids(1, seen - inside)]})
        return Found(cards, {f'W{n}' for n in range(inside)}, declared, pages=1)

    def test_five_may_be_missing_or_three_in_a_hundred(self):
        for seen, declared, short in (
            (95, 100, False), (94, 100, True),        # five of a small search
            (1949, 2009, False), (1948, 2009, True),  # 3% of a large one: 60.27
            (2003, 2009, False), (400, 350, False),
        ):
            with self.subTest(seen=seen, declared=declared):
                self.assertIs(self.found(seen, declared).short, short)

    def test_those_inside_a_group_were_seen(self):
        self.assertFalse(self.found(95, 100, inside=3).short)


class LimitTest(SearchCase):
    def test_the_requests_of_a_run_have_a_limit(self):
        portal = FakePortal(ids(1, 300))
        portal.attempts = scraper.MAX_SEARCH_REQUESTS - 2
        with self.assertRaisesRegex(SearchLimitError, '500 requests .* of the 500 allowed'):
            self.search(portal)
        self.assertEqual(len(portal.asked), 2)  # the two that were left

    def test_an_address_that_fails_past_the_limit_is_the_last_one(self):
        portal = FakePortal(ids(1, 300), answer=lambda *asked: {'error': 'no'})
        portal.attempts = scraper.MAX_SEARCH_REQUESTS - 1
        with self.assertRaises(PortalError):
            self.search(portal)
        with self.assertRaises(SearchLimitError):
            self.search(portal)
        self.assertEqual(len(portal.asked), 1)


class AnswerTest(unittest.TestCase):
    def test_an_answer_that_is_no_search_is_refused(self):
        def not_json():
            raise ValueError('x')
        for answer, problem in (
            (not_json, 'not JSON'), (lambda: [], 'without search results'),
            (lambda: {'error': 1}, 'without search results'),
            (lambda: {'results': []}, 'without their total'),
            (lambda: {'results': [], 'melidata_track': None}, 'without their total'),
        ):
            with self.subTest(problem=problem), self.assertRaisesRegex(ValueError, problem):
                scraper._read_search(SimpleNamespace(json=answer), None)

    def test_a_first_page_may_leave_results_out(self):
        page = a_page(148, plain('MLC1'))
        self.assertIs(scraper._read_search(SimpleNamespace(json=lambda: page), None), page)


if __name__ == '__main__':
    unittest.main()

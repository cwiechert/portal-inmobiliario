"""The daily command: what it does when a kind fails, and what it leaves out."""
import importlib.util
import logging
import unittest
from datetime import datetime, timedelta
from unittest import mock

import pandas as pd
from cards import a_card

from portal_inmobiliario.database import SyncResult
from portal_inmobiliario.kinds import KINDS, Kind
from portal_inmobiliario.paths import ROOT
from portal_inmobiliario.scraper import Found, SearchLimitError

# A script is no module of a package: it is loaded from its file.
SCRIPT = ROOT / 'scripts' / 'fetch_data.py'
_spec = importlib.util.spec_from_file_location('fetch_data', SCRIPT)
fetch_data = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fetch_data)

RENT_APARTMENT, RENT_HOUSE, SALE_HOUSE, SALE_APARTMENT = KINDS
RUN_AT = datetime(2026, 12, 13, 6, 12)


def a_search(portal: object, kind: Kind, *_: object, **__: object) -> Found:
    """One listing, whose id names the kind that was searched."""
    cards = pd.DataFrame([a_card(f'MLC-{kind.slug}')])
    cards['furnished'] = False
    return Found(cards, set(), 1, pages=2)


class RunCase(unittest.TestCase):
    """`run` with the portal, the database and the other steps put aside."""

    def setUp(self):
        self.did: list[str] = []
        self.engine = mock.MagicMock()
        self.conn = self.engine.connect.return_value.__enter__.return_value
        self.conn.commit.side_effect = lambda: self.did.append('commit')
        self.conn.rollback.side_effect = lambda: self.did.append('rollback')
        self.synced: dict[Kind, SyncResult | Exception] = {}
        for name, value in {
            'now_in_chile': lambda: RUN_AT,
            'get_engine': lambda: self.engine,
            'PortalClient': mock.MagicMock(),
            'loaded_kinds': lambda conn: [RENT_APARTMENT, RENT_HOUSE],
            'searched_kinds': mock.Mock(return_value=[]),
            'search_kind': mock.Mock(side_effect=a_search),
            'sync_properties': self.sync,
            'changed_content': self.compare,
            'move_kinds': mock.Mock(return_value=[]),
            **{step: mock.Mock(side_effect=lambda *_, step=step, **__: self.did.append(step))
               for step in ('create_missing_tables', 'record_search_run', 'sync_exchange_rates',
                            'assign_locations', 'read_listing_pages', 'check_rates_fresh')},
        }.items():
            patch = mock.patch.object(fetch_data, name, value)
            patch.start()
            self.addCleanup(patch.stop)
        environment = mock.patch.dict(fetch_data.os.environ)
        environment.start()
        self.addCleanup(environment.stop)
        fetch_data.os.environ.pop('GITHUB_EVENT_NAME', None)

    def compare(self, conn, listings) -> dict:
        self.did.append('compare')
        return {}

    def sync(self, conn, listings, found, run_at, kind) -> SyncResult:
        self.did.append(f'sync {kind.slug}')
        # What the search of this kind gave, cleaned as one of this kind, at the run's time.
        (row,) = listings.to_dict('records')
        assert (row['id'], row['operation'], row['property_type'], run_at) == (
            f'MLC-{kind.slug}', kind.operation, kind.property_type, RUN_AT)
        answer = self.synced.get(kind, SyncResult())
        if isinstance(answer, Exception):
            raise answer
        return answer

    def run_it(
        self, named: list[Kind] | None = None, max_pages: int = 100, dry_run: bool = False
    ) -> int:
        with self.assertLogs(fetch_data.logger, 'INFO') as logs:
            fetch_data.logger.info('start')
            code = fetch_data.run(named, max_pages, dry_run)
        self.lines = [record.getMessage() for record in logs.records][1:]
        self.errors = [record.getMessage() for record in logs.records
                       if record.levelno >= logging.ERROR]
        return code


class StepsTest(RunCase):
    def test_a_day_without_trouble(self):
        self.assertEqual(self.run_it(), 0)
        self.assertEqual(self.did, [
            'create_missing_tables', 'sync rent-apartment', 'commit', 'sync rent-house', 'commit',
            'record_search_run', 'sync_exchange_rates', 'assign_locations', 'read_listing_pages',
            'check_rates_fresh',
        ])
        fetch_data.read_listing_pages.assert_called_once_with(
            self.engine, [RENT_APARTMENT, RENT_HOUSE], 100,
            deadline=RUN_AT + timedelta(minutes=90),
        )
        self.assertEqual(self.errors, [])

    def test_what_the_searches_are_asked_for(self):
        self.run_it()
        # One client for all of them: it counts the requests of the run.
        fetch_data.PortalClient.assert_called_once_with()
        portal = fetch_data.PortalClient.return_value.__enter__.return_value
        lat, lon = (-33.4309416, -33.3622813), (-70.6045435, -70.4960356)
        filters = '_DisplayType_M_PriceRange_900000CLP-0CLP_BEDROOMS_1-*'
        self.assertEqual(fetch_data.search_kind.call_args_list, [
            mock.call(portal, kind, filters, lat, lon, log_totals=False)
            for kind in (RENT_APARTMENT, RENT_HOUSE)
        ])
        self.assertEqual(fetch_data.record_search_run.call_args.args[1:], (RUN_AT, lat, lon))

    def test_no_page_is_read_when_none_is_allowed(self):
        self.assertEqual(self.run_it(max_pages=0), 0)
        self.assertNotIn('read_listing_pages', self.did)

    def test_the_named_kinds_are_the_ones_searched(self):
        self.run_it([SALE_HOUSE])
        self.assertIn('sync sale-house', self.did)
        self.assertNotIn('sync rent-apartment', self.did)
        self.assertEqual(fetch_data.read_listing_pages.call_args.args[1], [SALE_HOUSE])

    def test_nothing_is_searched_while_no_kind_is_loaded(self):
        with mock.patch.object(fetch_data, 'loaded_kinds', lambda conn: []):
            with self.assertRaisesRegex(SystemExit, '--kinds'):
                fetch_data.run(None, 100, False)


class FailuresTest(RunCase):
    def test_a_kind_that_fails_is_not_stored_and_the_rest_goes_on(self):
        self.synced[RENT_APARTMENT] = RuntimeError('the portal answered another search')
        self.assertEqual(self.run_it(), 1)
        self.assertEqual(self.did[1:5], [
            'sync rent-apartment', 'sync rent-house', 'commit', 'record_search_run',
        ])
        self.assertIn('read_listing_pages', self.did)
        self.assertEqual(self.errors[-1], 'This run failed in: rent-apartment')
        self.assertEqual(list(fetch_data.move_kinds.call_args.args[1]), [RENT_HOUSE])

    def test_one_that_came_short_is_stored_and_fails_the_run(self):
        self.synced[RENT_HOUSE] = SyncResult(incomplete='short')
        self.assertEqual(self.run_it(), 1)
        self.assertEqual(self.did.count('commit'), 2)
        self.assertEqual(self.errors[-1], 'This run failed in: rent-house')

    def test_no_run_is_recorded_when_every_kind_failed(self):
        self.synced = dict.fromkeys(KINDS, RuntimeError('no'))
        self.assertEqual(self.run_it(), 1)
        self.assertNotIn('record_search_run', self.did)
        self.assertNotIn('commit', self.did)
        self.assertIn('sync_exchange_rates', self.did)

    def test_the_stop_on_requests_ends_the_searches(self):
        def search(portal, kind, *args, **options):
            if kind == RENT_HOUSE:
                raise SearchLimitError('501 requests')
            return a_search(portal, kind)

        fetch_data.search_kind.side_effect = search
        self.assertEqual(self.run_it([*KINDS]), 1)
        self.assertEqual(fetch_data.search_kind.call_count, 2)
        self.assertIn('commit', self.did)
        self.assertEqual(
            self.errors[-1], 'This run failed in: rent-house, sale-house, sale-apartment'
        )

    def test_listings_outside_the_rectangle_fail_the_kind(self):
        # Six of another city: one more than is let through.
        cards = pd.DataFrame([a_card(f'MLC{n}', lat='-34.5') for n in range(6)])
        cards['furnished'] = False
        fetch_data.search_kind.side_effect = [Found(cards, set(), 6, pages=2)]
        self.assertEqual(self.run_it([RENT_HOUSE]), 1)
        self.assertNotIn('sync rent-house', self.did)

    def test_a_day_without_new_rates_is_no_failure(self):
        fetch_data.sync_exchange_rates.side_effect = OSError('no answer')
        self.assertEqual(self.run_it(), 0)
        self.assertIn('read_listing_pages', self.did)

    def test_a_step_that_fails_does_not_stop_the_next_ones(self):
        self.synced[RENT_HOUSE] = SyncResult(incomplete='short')
        fetch_data.move_kinds.return_value = ['MLC7']
        fetch_data.assign_locations.side_effect = RuntimeError('no blocks')
        fetch_data.read_listing_pages.side_effect = RuntimeError('ten in a row')
        fetch_data.check_rates_fresh.side_effect = RuntimeError('eight days old')
        self.assertEqual(self.run_it(), 1)
        fetch_data.check_rates_fresh.assert_called_once_with(self.engine)
        # The last two lines of the log say all that went wrong.
        self.assertEqual(self.errors[-2:], [
            'This run failed in: rent-house, the zoning blocks, the listing pages, '
            'the exchange rates',
            'These listings changed kind: MLC7',
        ])

    def test_a_listing_that_changed_kind_ends_the_run_with_1(self):
        fetch_data.move_kinds.return_value = ['MLC7']
        self.assertEqual(self.run_it(), 1)
        self.assertEqual(self.errors, ['These listings changed kind: MLC7'])


class ScheduleTest(RunCase):
    """The workflow has a second hour, for the days on which the first does not start."""

    def start(
        self, event: str, searched: list[Kind], named: list[Kind] | None = None, attempt: int = 1
    ) -> int:
        fetch_data.os.environ['GITHUB_EVENT_NAME'] = event
        fetch_data.os.environ['GITHUB_RUN_ATTEMPT'] = str(attempt)
        fetch_data.searched_kinds.return_value = searched
        return self.run_it(named)

    def test_a_scheduled_run_leaves_out_what_was_searched_in_the_hours_before(self):
        self.assertEqual(self.start('schedule', [RENT_APARTMENT]), 0)
        fetch_data.searched_kinds.assert_called_once_with(self.conn, RUN_AT - timedelta(hours=8))
        self.assertNotIn('sync rent-apartment', self.did)
        self.assertIn('sync rent-house', self.did)

    def test_it_ends_at_once_when_nothing_is_left(self):
        self.assertEqual(self.start('schedule', [RENT_APARTMENT, RENT_HOUSE]), 0)
        self.assertEqual(self.did, ['create_missing_tables'])
        fetch_data.PortalClient.assert_not_called()

    def test_so_does_one_whose_command_names_its_kinds(self):
        self.start('schedule', [RENT_APARTMENT], named=[RENT_APARTMENT, SALE_HOUSE])
        self.assertNotIn('sync rent-apartment', self.did)
        self.assertIn('sync sale-house', self.did)

    def test_one_that_somebody_starts_again_does_everything(self):
        self.start('schedule', [RENT_APARTMENT, RENT_HOUSE], attempt=2)
        self.assertIn('sync rent-apartment', self.did)

    def test_a_run_started_by_hand_does_what_it_is_told(self):
        self.start('workflow_dispatch', [RENT_APARTMENT, RENT_HOUSE])
        self.assertIn('sync rent-apartment', self.did)
        fetch_data.searched_kinds.assert_not_called()


class DryRunTest(RunCase):
    def test_it_syncs_rolls_back_and_goes_no_further(self):
        self.assertEqual(self.run_it(dry_run=True), 0)
        # It compares first: the sync writes the new contents before they are rolled back.
        self.assertEqual(self.did, [
            'compare', 'sync rent-apartment', 'rollback', 'compare', 'sync rent-house', 'rollback',
        ])
        fetch_data.move_kinds.assert_not_called()
        self.assertTrue(fetch_data.search_kind.call_args.kwargs['log_totals'])
        self.assertEqual(self.lines[-1], 'Dry run: nothing was written')

    def test_it_names_what_changed(self):
        changed = {'MLC1': ['price'], 'MLC2': ['price'], 'MLC3': ['bedrooms', 'title'], 'MLC4': []}
        with mock.patch.object(fetch_data, 'changed_content', lambda conn, listings: changed):
            self.run_it([RENT_APARTMENT], dry_run=True)
        self.assertEqual(self.lines[:5], [
            'rent-apartment: MLC1 differs in price',
            'rent-apartment: MLC2 differs in price',
            'rent-apartment: MLC3 differs in bedrooms, title',
            'rent-apartment: MLC4 differs in no column: the hash is computed in another way',
            'rent-apartment: 4 stored listings have another content (price 2; bedrooms, title 1; '
            'no column: the hash is computed in another way 1)',
        ])

    def test_it_fails_when_a_kind_does(self):
        self.synced[RENT_HOUSE] = RuntimeError('short')
        self.assertEqual(self.run_it(dry_run=True), 1)


class CommandTest(unittest.TestCase):
    def called(self, *arguments: str) -> mock.Mock:
        with (
            mock.patch.object(fetch_data, 'run', return_value=7) as run,
            mock.patch.object(fetch_data, 'keep_awake'),
            mock.patch.object(fetch_data.logging, 'basicConfig'),
            mock.patch('sys.argv', ['fetch_data.py', *arguments]),
        ):
            self.assertEqual(fetch_data.main(), 7)  # the exit code is the run's
        return run

    def test_what_the_arguments_mean(self):
        self.called().assert_called_once_with(None, 100, False)
        self.called(
            '--kinds', 'sale-house', 'rent-house', '--max-pages', '0', '--dry-run'
        ).assert_called_once_with([RENT_HOUSE, SALE_HOUSE], 0, True)

    def test_the_exit_code_reaches_the_shell(self):
        self.assertTrue(SCRIPT.read_text('utf-8').endswith('    raise SystemExit(main())\n'))


if __name__ == '__main__':
    unittest.main()

"""The pipeline's clock (clock.py): Chile's time, whatever the computer is set to.

    python -m unittest discover -s tests
"""
import re
import unittest
from datetime import UTC, datetime
from unittest import mock

from portal_inmobiliario import clock
from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.paths import ROOT

# What asks the computer, or the server of the database, for its own time or day: called, or
# handed on as a function (`default=datetime.now`).
LOCAL_CLOCK = re.compile(
    r'\b(?:datetime\.(?:now|today|utcnow)|date\.today|time\.localtime|Timestamp\.(?:now|today)'
    r'|func\.(?:now|current_\w+|localtime\w*))\b'
)


def at(utc: datetime):
    """The clock stands still at `utc`, for whoever asks it with a time zone."""
    fake = mock.Mock(spec=datetime)
    fake.now.side_effect = lambda zone: utc.astimezone(zone)
    return mock.patch.object(clock, 'datetime', fake)


class ClockTest(unittest.TestCase):
    def test_the_time_in_chile_in_summer_and_in_winter(self):
        with at(datetime(2026, 12, 13, 17, 2, 18, tzinfo=UTC)):
            self.assertEqual(now_in_chile(), datetime(2026, 12, 13, 14, 2, 18))
        with at(datetime(2026, 7, 1, 17, 2, 18, tzinfo=UTC)):
            self.assertEqual(now_in_chile(), datetime(2026, 7, 1, 13, 2, 18))

    def test_the_day_is_chiles_too(self):
        with at(datetime(2026, 12, 14, 1, 30, tzinfo=UTC)):
            self.assertEqual(now_in_chile().date().isoformat(), '2026-12-13')

    def test_it_carries_no_zone(self):
        # The columns have none: one that came with a zone would be turned into the session's.
        self.assertIsNone(now_in_chile().tzinfo)

    def test_no_other_module_asks_the_computer_for_its_time(self):
        files = [*(ROOT / 'src').rglob('*.py'), *(ROOT / 'scripts').glob('*.py')]
        found = [
            f'{path.relative_to(ROOT).as_posix()}:{number}'
            for path in files if path.name != 'clock.py'
            for number, line in enumerate(path.read_text(encoding='utf-8').splitlines(), 1)
            if LOCAL_CLOCK.search(line)
        ]
        self.assertGreater(len(files), 10)
        self.assertEqual(found, [])


if __name__ == '__main__':
    unittest.main()

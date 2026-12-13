"""The clock of the pipeline.

Every time it stores is Chile's local time without a zone, and the views read it as such. So no
other module asks the computer for its own time: a PC that is set to another country's, or a
runner set to UTC, would store hours and days that are not Chile's.
"""
from datetime import datetime
from zoneinfo import ZoneInfo

# Windows has no list of time zones of its own: there it comes from the tzdata package, which
# pandas installs.
CHILE = ZoneInfo('America/Santiago')


def now_in_chile() -> datetime:
    """The time in Santiago, naive, wherever the computer is."""
    return datetime.now(CHILE).replace(tzinfo=None)

"""Keep the computer awake while a long command runs."""
import ctypes
import logging
import sys
from collections.abc import Iterator
from contextlib import contextmanager

logger = logging.getLogger(__name__)

# Flags of Windows' SetThreadExecutionState: the system is in use, and it stays so until the
# next call instead of for one idle period.
ES_SYSTEM_REQUIRED = 0x00000001
ES_CONTINUOUS = 0x80000000


@contextmanager
def keep_awake() -> Iterator[None]:
    """Ask Windows not to go to sleep by itself until the block ends.

    A PC that sleeps after some minutes without use pauses everything that runs, and a search
    or a batch of pages runs for more than an hour. The request is this thread's and ends with
    it at the latest, so no setting of the PC changes. The screen may still turn off, and
    closing the lid still suspends. On any other system (the daily job's Linux) nothing is done.
    """
    if sys.platform != 'win32':
        yield
        return

    set_state = ctypes.WinDLL('kernel32').SetThreadExecutionState
    set_state.argtypes = [ctypes.c_uint32]
    set_state.restype = ctypes.c_uint32  # the state before the call; 0 when Windows refuses
    if set_state(ES_CONTINUOUS | ES_SYSTEM_REQUIRED):
        logger.info('Windows will not go to sleep by itself while this runs')
    else:
        logger.warning('Windows did not take the request to stay awake: the PC may go to sleep')
    try:
        yield
    finally:
        set_state(ES_CONTINUOUS)

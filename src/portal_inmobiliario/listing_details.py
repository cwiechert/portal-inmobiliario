"""Read each listing's own page for what the search results don't have.

That is its gallery (kept as the ids of its pictures on the portal's picture server), its
specifications, its publication date and its building fees ("gastos comunes").

    python -m portal_inmobiliario.listing_details --max-pages N [--kinds K [K ...]]
                                                  [--backlog | --without-fee] [--pause S]

    --max-pages N   how many pages to ask for at most; the command does not start without it
    --kinds         the kinds to read; the loaded ones when it is left out
    --backlog       also the listings first seen on their kind's first day: a first load,
                    which is read from the PC (the last ones of it need no --backlog)
    --without-fee   read again the pages of the listed rents that have no fee stored
    --pause S       seconds to wait before each page (1)

The daily run reads the pages of its new listings with the same function, read_listing_pages.
No picture is downloaded: the web app loads them from the portal.
"""
import argparse
import logging
import re
import time
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta

from sqlalchemy import (
    Alias, ColumnElement, Connection, Date, Delete, Engine, Join, Row, Select, Text, Update,
    all_, and_, case, cast, delete, func, literal, or_, select, tuple_, update,
)
from sqlalchemy.dialects.postgresql import ARRAY, Insert, insert

from portal_inmobiliario.awake import keep_awake
from portal_inmobiliario.clock import now_in_chile
from portal_inmobiliario.database import (
    exchange_rates, get_engine, listing_kinds, properties, property_pages,
)
from portal_inmobiliario.kinds import KINDS, Kind, loaded_kinds, parse_kinds
from portal_inmobiliario.portal_client import PortalClient, PortalError, PortalGone
from portal_inmobiliario.scraper import (
    MAX_SPECS, MOBILE_BROWSER, ListingPage, fetch_listing_page,
)

logger = logging.getLogger(__name__)

# This many pages failing one after another is not bad luck: the portal is refusing its pages,
# and each further one would only spend more attempts.
MAX_FAILURES_IN_A_ROW = 10

QUEUE_SIZE = 100  # pages taken from the queue at a time
# The requests a run of the reader may send for each page it is allowed, every attempt
# counted. A page that is answered at once takes one.
MAX_REQUESTS_PER_PAGE = 3
# Runs in a row that a page may end failed or gone. After them it is left alone.
MAX_RUNS_PER_PAGE = 3
# How long a failed page waits before it is asked again: under a day, so that the next daily run
# asks for it whatever the hour GitHub starts it at.
FAILED_AGAIN_AFTER = timedelta(hours=12)
# The pages of a first load that a run may ask for without `backlog`. A first load that was read
# always leaves some: pages that failed then, and listings that had ended by then and are
# published again, six of them on the day after the first one. More than this is a first load
# that is still to be read.
MAX_LEFT_OF_FIRST_LOAD = 100
# The view all_listings_v counts a rent's fee from this share of the rent on.
LOWEST_FEE_SHARE = 0.02
# What a failed page's error says of the answer: "...; last: not the page of the listing: HTTP
# 200 from https://..." (portal_client.py).
ANSWER_PATTERN = re.compile(r'; last: (.+?): HTTP (\d{3}) from ')


@dataclass
class _Unread:
    """A page that failed or was gone in this run, with what puts its row back."""
    listing_id: str
    status: str             # 'failed' | 'gone'
    checked_at: datetime    # what this run wrote in its row
    before: Row | None      # checked_at, status and attempts as they were; None for a new row
    reason: str


@dataclass
class _Tally:
    """What a run of the reader did, for its last line."""
    asked: int = 0
    gone: int = 0
    failed: int = 0
    of_projects: int = 0
    with_date: int = 0
    with_fee: int = 0
    galleries: list[int] = field(default_factory=list)  # the pictures of each page read
    # The fee, the rent and its currency of each house for rent whose page states a fee.
    house_fees: list[tuple[int, float, str]] = field(default_factory=list)

    def count_read(self, listing: Row, page: ListingPage) -> None:
        self.galleries.append(len(page.picture_ids))
        self.of_projects += _is_project(listing.attributes)
        self.with_date += page.published_date is not None
        self.with_fee += page.common_expenses_clp is not None
        if page.common_expenses_clp is not None and (
            (listing.operation, listing.property_type) == ('rent', 'house')
        ):
            self.house_fees.append((page.common_expenses_clp, listing.price, listing.currency))


def read_listing_pages(
    engine: Engine,
    kinds: list[Kind],
    max_pages: int,
    backlog: bool = False,
    without_fee: bool = False,
    pause: float = 1.0,
    deadline: datetime | None = None,
) -> None:
    """Ask for the pages that wait among the listed listings of `kinds`, and store them.

    The queue: the pages never asked first, rents before sales, newest first. A page that
    failed waits FAILED_AGAIN_AFTER, one that was gone waits for a sync to find its listing
    again, and after MAX_RUNS_PER_PAGE such runs in a row a page is left alone. Without
    `backlog` the listings first seen on their kind's first day stay out while more than
    MAX_LEFT_OF_FIRST_LOAD of them wait: they are a first load, which is read from the PC and
    not by the daily job. With `without_fee` the queue is another one: the read pages of the
    listed rents that have no fee stored, the one read longest ago first.

    Each page is stored in a transaction of its own, so a run that is stopped keeps what it
    read and the same command goes on from there. A run ends when `max_pages` were asked,
    at `deadline`, and when its requests pass MAX_REQUESTS_PER_PAGE for each page allowed.
    MAX_FAILURES_IN_A_ROW pages in a row that failed, or that were gone, end it with an
    error. The rows of those that failed are put back as they were: the portal is refusing
    its pages, and none of them counts as an attempt. Those that were gone keep theirs, or the
    same ones would come first and end every later run too. With `without_fee` they do come
    first again, until a sync ends their listings (a `read` row is left as it is), so there the
    pages that are gone are not counted. A run in which every page failed, two or more, ends
    with an error as well.
    """
    tally = _Tally()
    streak: list[_Unread] = []
    backlog = backlog or _first_load_is_read(engine, kinds)
    with PortalClient(MOBILE_BROWSER) as portal:
        for listing in _waiting(engine, kinds, max_pages, backlog, without_fee):
            if deadline is not None and now_in_chile() >= deadline:
                logger.warning('The pages stop here: it is past %s', f'{deadline:%H:%M}')
                break
            time.sleep(pause)  # be polite to the portal
            tally.asked += 1
            try:
                page = fetch_listing_page(portal, listing.id, listing.url)
            except PortalError as error:
                status = 'gone' if isinstance(error, PortalGone) else 'failed'
                logger.warning('The page of %s %s: %s', listing.id,
                               'is gone' if status == 'gone' else 'failed', error)
                checked_at = now_in_chile()
                before = _save_unread(engine, listing.id, checked_at, status)
                if status == 'gone':
                    tally.gone += 1
                else:
                    tally.failed += 1
                if streak and streak[-1].status != status:
                    streak.clear()
                if status == 'failed' or not without_fee:
                    streak.append(
                        _Unread(listing.id, status, checked_at, before, _reason(error))
                    )
                if len(streak) == MAX_FAILURES_IN_A_ROW:
                    break
            else:
                _save_page(engine, listing.id, now_in_chile(), page)
                tally.count_read(listing, page)
                streak.clear()
                if len(page.specs) == MAX_SPECS:
                    logger.warning(
                        'The page of %s states %d specifications or more: what it states '
                        'after them is not stored', listing.id, MAX_SPECS,
                    )
            if portal.attempts > MAX_REQUESTS_PER_PAGE * max_pages:
                logger.warning(
                    'The pages stop here: %d requests for %d pages, more than %d for each of '
                    'the %d allowed',
                    portal.attempts, tally.asked, MAX_REQUESTS_PER_PAGE, max_pages,
                )
                break
            if tally.asked % 100 == 0:
                logger.info('%d pages asked, %d read', tally.asked, len(tally.galleries))

    in_a_row = len(streak) == MAX_FAILURES_IN_A_ROW
    were_gone = in_a_row and streak[-1].status == 'gone'
    if in_a_row and not were_gone:
        _put_back(engine, streak)
    _log_outcome(engine, kinds, tally)
    if in_a_row:
        ended, next_time = (
            ('were gone', 'those pages are asked again once a sync finds their listings')
            if were_gone else
            ('failed', 'the rows of those pages are as they were before, so they are asked again')
        )
        raise RuntimeError(
            f'{len(streak)} pages in a row {ended}, after {len(tally.galleries)} that were '
            f'read. The error that repeated: {_repeated(streak)}. The portal may be blocking '
            f'requests; {next_time}.'
        )
    if tally.failed == tally.asked > 1:
        raise RuntimeError(
            f'The {tally.asked} pages asked for failed. The error that repeated: '
            f'{_repeated(streak)}. The portal may be blocking requests.'
        )


def _waiting(
    engine: Engine, kinds: list[Kind], max_pages: int, backlog: bool, without_fee: bool
) -> Iterator[Row]:
    """The listings whose page is to be asked for, in the order of the queue, `max_pages` at most.

    The queue is read QUEUE_SIZE at a time and again after each lot, without the pages already
    given. So a page that fails is asked once in a run, and one that another process read in
    the meantime is not asked at all.
    """
    given: list[str] = []
    while len(given) < max_pages:
        size = min(QUEUE_SIZE, max_pages - len(given))
        with engine.connect() as conn:
            lot = conn.execute(
                _queue(kinds, backlog, without_fee, given, now_in_chile(), size)
            ).all()
        if not lot:
            return
        for listing in lot:
            given.append(listing.id)
            yield listing


def _queue(
    kinds: list[Kind], backlog: bool, without_fee: bool, given: list[str], now: datetime,
    size: int,
) -> Select:
    """The next `size` listings of the queue, without the ones in `given`."""
    p, g = properties.alias('p'), property_pages.alias('g')
    query = (
        # What follows the address is for the run's last line.
        select(p.c.id, p.c.url, p.c.operation, p.c.property_type, p.c.attributes, p.c.price,
               p.c.currency)
        .where(p.c.delisted_at.is_(None), _of_kinds(p, kinds),
               p.c.id != all_(literal(given, ARRAY(Text))))
        .limit(size)
    )
    if without_fee:
        return (
            query.select_from(p.join(g, g.c.property_id == p.c.id))
            .where(p.c.operation == 'rent', p.c.common_expenses_clp.is_(None),
                   g.c.status == 'read')
            .order_by(g.c.checked_at, p.c.id)
        )
    k = listing_kinds.alias('k')
    query = (
        query.select_from(_with_page(p, k, g))
        .where(_due(p, g, now))
        .order_by(g.c.property_id.is_not(None), p.c.operation != 'rent',
                  p.c.inserted_at.desc(), p.c.id)
    )
    return query if backlog else query.where(~_first_load(p, k))


def _first_load_is_read(engine: Engine, kinds: list[Kind]) -> bool:
    """Whether what waits of the first loads of `kinds` is only what they always leave."""
    with engine.connect() as conn:
        standing = conn.execute(_standing(kinds, now_in_chile())).one()
    return standing.first_load_waiting <= MAX_LEFT_OF_FIRST_LOAD


def _standing(kinds: list[Kind], now: datetime) -> Select:
    """Among the listed listings of `kinds`: pages that wait, those of a first load, left alone."""
    p, k, g = properties.alias('p'), listing_kinds.alias('k'), property_pages.alias('g')
    due, first_load = _due(p, g, now), _first_load(p, k)
    return (
        select(
            func.count().filter(due, ~first_load).label('waiting'),
            func.count().filter(due, first_load).label('first_load_waiting'),
            func.count().filter(
                g.c.status.in_(('failed', 'gone')), g.c.attempts >= MAX_RUNS_PER_PAGE
            ).label('left_alone'),
        )
        .select_from(_with_page(p, k, g))
        .where(p.c.delisted_at.is_(None), _of_kinds(p, kinds))
    )


def _covers_changed(kinds: list[Kind]) -> Select:
    """Per kind, the listed listings whose cover is no longer the one their page was read with."""
    p, g = properties.alias('p'), property_pages.alias('g')
    return (
        select(p.c.operation, p.c.property_type, func.count().label('covers'))
        .select_from(p.join(g, g.c.property_id == p.c.id))
        .where(p.c.delisted_at.is_(None), _of_kinds(p, kinds), g.c.status == 'read',
               p.c.cover_id.is_distinct_from(g.c.cover_at_read))
        .group_by(p.c.operation, p.c.property_type)
    )


def _rates(today: date) -> Select:
    """The value in pesos of each currency: its newest stored rate that is not after `today`."""
    return (
        select(exchange_rates.c.currency, exchange_rates.c.clp_value)
        .where(exchange_rates.c.rate_date <= today)
        .distinct(exchange_rates.c.currency)
        .order_by(exchange_rates.c.currency, exchange_rates.c.rate_date.desc())
    )


def _with_page(p: Alias, k: Alias, g: Alias) -> Join:
    """Each listing with the first day of its kind, and with its page's row if it has one."""
    return (
        p.join(k, and_(k.c.operation == p.c.operation, k.c.property_type == p.c.property_type))
        .outerjoin(g, g.c.property_id == p.c.id)
    )


def _of_kinds(p: Alias, kinds: list[Kind]) -> ColumnElement[bool]:
    return tuple_(p.c.operation, p.c.property_type).in_(
        [(kind.operation, kind.property_type) for kind in kinds]
    )


def _due(p: Alias, g: Alias, now: datetime) -> ColumnElement[bool]:
    """A page to ask for: never asked, failed long enough ago, or gone and seen by a sync since."""
    return or_(
        g.c.property_id.is_(None),
        and_(g.c.status == 'failed', g.c.attempts < MAX_RUNS_PER_PAGE,
             g.c.checked_at < now - FAILED_AGAIN_AFTER),
        and_(g.c.status == 'gone', g.c.attempts < MAX_RUNS_PER_PAGE,
             p.c.last_seen_at > g.c.checked_at),
    )


def _first_load(p: Alias, k: Alias) -> ColumnElement[bool]:
    """A listing first seen on its kind's first day."""
    return cast(p.c.inserted_at, Date) <= k.c.first_day


def _page_row(
    listing_id: str, checked_at: datetime, status: str, page: ListingPage | None = None
) -> Insert:
    """Write the row of a page that was asked for; `page` is what it gave, when it was read.

    A page not read leaves a row that is `read` whole, so the app goes on showing the gallery
    that is stored. On any other row it counts one more run; a read page starts the count
    again. The gallery is written only by a page that has one: it is never emptied.
    """
    values = {
        'property_id': listing_id, 'checked_at': checked_at, 'status': status,
        'attempts': 1 if page is None else 0,
    }
    if page is not None:
        values |= {
            'picture_ids': page.picture_ids,
            'cover_at_read': (
                select(properties.c.cover_id).where(properties.c.id == listing_id)
                .scalar_subquery()
            ),
            'specs': page.specs,
        }
    statement = insert(property_pages).values(values)
    stored, new = property_pages.c, statement.excluded
    read = new.status == 'read'
    return statement.on_conflict_do_update(
        index_elements=[stored.property_id],
        set_={
            'checked_at': new.checked_at,
            'status': new.status,
            'attempts': case((read, 0), else_=stored.attempts + 1),
            'picture_ids': case(
                (func.cardinality(new.picture_ids) > 0, new.picture_ids),
                else_=stored.picture_ids,
            ),
            'cover_at_read': case((read, new.cover_at_read), else_=stored.cover_at_read),
            'specs': case((read, new.specs), else_=stored.specs),
        },
        where=or_(stored.status != 'read', read),
    )


def _save_page(engine: Engine, listing_id: str, checked_at: datetime, page: ListingPage) -> None:
    """Store a page that was read, in one transaction: its row, and the date and fees it states."""
    with engine.begin() as conn:
        conn.execute(_page_row(listing_id, checked_at, 'read', page))
        if page.published_date:
            # Write once: the page gives a relative date ("hace 3 meses"), so a later reading
            # would move a stored date forward.
            conn.execute(
                update(properties)
                .where(properties.c.id == listing_id,
                       properties.c.published_date_approx.is_(None))
                .values(published_date_approx=page.published_date)
            )
        if page.common_expenses_clp is not None:
            # Not write-once: the fee is an absolute figure, so every reading stores what the
            # page states now. A page that states none leaves the stored one alone.
            conn.execute(
                update(properties).where(properties.c.id == listing_id)
                .values(common_expenses_clp=page.common_expenses_clp)
            )


def _save_unread(
    engine: Engine, listing_id: str, checked_at: datetime, status: str
) -> Row | None:
    """Store that a page failed or was gone, in one transaction; return its row as it was."""
    stored = property_pages.c
    with engine.begin() as conn:
        before = conn.execute(
            select(stored.checked_at, stored.status, stored.attempts)
            .where(stored.property_id == listing_id)
        ).first()
        conn.execute(_page_row(listing_id, checked_at, status))
    return before


def _put_back(engine: Engine, streak: list[_Unread]) -> None:
    """Undo, in one transaction, what this run wrote in the rows of the pages of `streak`."""
    with engine.begin() as conn:
        for statement in _put_back_statements(streak):
            conn.execute(statement)


def _put_back_statements(streak: list[_Unread]) -> list[Delete | Update]:
    """One statement a page: a row that was new goes, another gets its three values back."""
    stored = property_pages.c
    statements: list[Delete | Update] = []
    for unread in streak:
        # Only a row that is still as this run left it: a row that was `read` was not written,
        # and another process may have read the page since.
        written = and_(stored.property_id == unread.listing_id,
                       stored.checked_at == unread.checked_at)
        if unread.before is None:
            statements.append(delete(property_pages).where(written))
        else:
            statements.append(update(property_pages).where(written).values(
                checked_at=unread.before.checked_at, status=unread.before.status,
                attempts=unread.before.attempts,
            ))
    return statements


def _log_outcome(engine: Engine, kinds: list[Kind], tally: _Tally) -> None:
    """Log what a run did and where the pages of `kinds` stand; the last line is the summary."""
    with engine.connect() as conn:
        waiting, first_load_waiting, left_alone = conn.execute(
            _standing(kinds, now_in_chile())
        ).one()
        covers = {
            (operation, property_type): count
            for operation, property_type, count in conn.execute(_covers_changed(kinds))
        }
        rates = dict(conn.execute(_rates(now_in_chile().date())).all()) if tally.house_fees else {}

    if tally.house_fees:
        shares = _fee_shares(tally.house_fees, {'CLP': 1, **rates})
        logger.info(
            'Houses for rent: %d with a fee, %d of them under %.0f%% of the rent',
            len(tally.house_fees), sum(share < LOWEST_FEE_SHARE for share in shares),
            LOWEST_FEE_SHARE * 100,
        )
    logger.info('Covers changed since their page was read: %s', ', '.join(
        f'{kind.slug} {covers.get((kind.operation, kind.property_type), 0)}' for kind in kinds
    ))
    galleries = (
        f'galleries {min(tally.galleries)} to {max(tally.galleries)} pictures'
        if tally.galleries else 'no gallery'
    )
    logger.info(
        'Pages: %d asked, %d read (%d of projects), %d gone, %d failed; %s; %d with a date, '
        '%d with a fee; %d waiting, %d of the first load waiting, %d left alone',
        tally.asked, len(tally.galleries), tally.of_projects, tally.gone, tally.failed,
        galleries, tally.with_date, tally.with_fee, waiting, first_load_waiting, left_alone,
    )


def _fee_shares(fees: list[tuple[int, float, str]], rates: dict) -> list[float]:
    """Each fee as a share of its rent; `rates` is the value in pesos of each currency.

    A rent that has no value in pesos (a currency without a stored rate) is left out.
    """
    return [
        fee / (price * float(rates[currency]))
        for fee, price, currency in fees if price and currency in rates
    ]


def _is_project(attributes: list[str] | None) -> bool:
    """Whether a card's texts give ranges ("1 a 2 baños", "23 - 56 m² útiles"): a project's card.

    The rule of the view all_listings_v (is_project).
    """
    return any(' a ' in text or ' - ' in text for text in attributes or [])


def _repeated(streak: list[_Unread]) -> str:
    """The reason most of the pages of `streak` have."""
    return Counter(unread.reason for unread in streak).most_common(1)[0][0]


def _reason(error: PortalError) -> str:
    """What an error says without naming its listing: the part that repeats in a block."""
    message = str(error)
    if isinstance(error, PortalGone):
        return message.partition(' from ')[0]  # "HTTP 404"
    answer = ANSWER_PATTERN.search(message)
    if answer:
        return f'{answer.group(1)} (HTTP {answer.group(2)})'
    return message.partition('; last: ')[2] or message  # a network error, in curl's words


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        '--max-pages', type=int, required=True, metavar='N',
        help='how many pages to ask for at most',
    )
    parser.add_argument(
        '--kinds', nargs='+', metavar='K',
        help=f'the kinds to read ({" ".join(kind.slug for kind in KINDS)}); '
             'the loaded ones when it is left out',
    )
    queue = parser.add_mutually_exclusive_group()
    queue.add_argument(
        '--backlog', action='store_true',
        help="also the listings first seen on their kind's first day (a first load)",
    )
    queue.add_argument(
        '--without-fee', action='store_true',
        help='read again the pages of the listed rents that have no fee stored',
    )
    parser.add_argument(
        '--pause', type=float, default=1.0, metavar='S',
        help='seconds to wait before each page (default: 1)',
    )
    args = parser.parse_args()
    if args.max_pages < 0 or args.pause < 0:
        parser.error('--max-pages and --pause take no negative number')
    try:
        named = parse_kinds(args.kinds) if args.kinds else None
    except ValueError as error:
        parser.error(str(error))

    logging.basicConfig(
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s: %(message)s',
    )
    with keep_awake():
        engine = get_engine()
        with engine.connect() as conn:
            loaded = loaded_kinds(conn)
        kinds = loaded if named is None else named
        # A kind has listings only once it was searched, and the queue is empty without its
        # first day: asked for all the same, it would read as a load that is complete.
        not_loaded = [kind.slug for kind in kinds if kind not in loaded]
        if not kinds or not_loaded:
            raise SystemExit(
                f'Not searched yet, so there is no page to read: {", ".join(not_loaded)}'
                if not_loaded else 'No kind is loaded yet: there is no page to read'
            )
        read_listing_pages(
            engine, kinds, args.max_pages, backlog=args.backlog, without_fee=args.without_fee,
            pause=args.pause,
        )


if __name__ == '__main__':
    main()

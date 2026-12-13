"""Check that the database exposes to the browser exactly what the web app needs, and no more.

    python scripts/verify_db.py                  read-only: the checks V1 to V7, how long the
                                                 app's first request takes, and a report per
                                                 kind (listed, pages read, newest writes)
    python scripts/verify_db.py --write-checks   also V8, per-user writes (needs the real user
                                                 to exist), and V9, the insert of a pipeline
                                                 that names no kind; each inside a transaction
                                                 that is always rolled back

Prints PASS, FAIL or SKIP per check and INFO for the report, and exits with 1 if any check fails.
"""
import argparse
import json
import logging
import os
import sys
import time
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import datetime

import requests
from dotenv import dotenv_values, load_dotenv
from sqlalchemy import Connection, Engine, insert, text
from sqlalchemy.exc import DBAPIError

from portal_inmobiliario.database import DATA_COLUMNS, get_engine, properties
from portal_inmobiliario.paths import ENV_FILE, WEB_ENV_FILE

logger = logging.getLogger(__name__)

TABLES = {
    'property_data', 'property_history', 'property_pictures',
    'exchange_rates', 'schema_migrations', 'user_listing_state',
    'geo_locations',  # not read by the web app yet: RLS on, nothing granted
    'search_runs', 'listing_kinds', 'property_pages',
}
# listings_v is for the web app bundles deployed before all_listings_v: the rent apartments.
VIEWS = {'current_rates_v', 'listings_v', 'all_listings_v', 'price_history_v'}
READ_ONLY_TABLES = {
    'property_data', 'property_history', 'property_pictures', 'exchange_rates', 'search_runs',
    'listing_kinds', 'property_pages',
}
USER_STATE_TABLE = 'user_listing_state'
PRIVILEGES = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']
BUCKET = 'property-pictures'
PERMISSION_DENIED = '42501'
NOT_NULL_VIOLATION = '23502'
REQUEST_TIMEOUT = 15
TEST_USER_ID = '00000000-0000-0000-0000-000000000001'  # does not exist; only used as a JWT subject
MODES = ('rent', 'sale')         # the app loads one operation at a time
PAGE_SIZE = 1000                 # rows the API returns per request
API_STATEMENT_TIMEOUT = '8s'     # where the API cuts a signed-in user's request
FIRST_REQUEST_LIMIT = 2.0        # seconds a mode's first request may take

Check = tuple[str, str]  # (status, detail)


@contextmanager
def read_only(engine: Engine, one_snapshot: bool = False) -> Iterator[Connection]:
    """A transaction that cannot write and is always rolled back.

    With `one_snapshot` every statement of it sees the database as its first one did, so two
    readings can be compared while a run is writing.
    """
    with engine.connect() as conn:
        transaction = conn.begin()
        conn.execute(text('set transaction read only'))
        if one_snapshot:
            conn.execute(text('set transaction isolation level repeatable read'))
        try:
            yield conn
        finally:
            transaction.rollback()


def set_claims(conn: Connection, **claims: object) -> None:
    """Make auth.uid() and auth.jwt() see these JWT claims for the rest of the transaction."""
    conn.execute(
        text("select set_config('request.jwt.claims', :claims, true)"),
        {'claims': json.dumps({'role': 'authenticated', **claims})},
    )


def is_permission_denied(error: DBAPIError) -> bool:
    return getattr(error.orig, 'pgcode', None) == PERMISSION_DENIED


def check_objects(engine: Engine) -> Check:
    """V1: only the expected tables and views exist in public, with RLS and security_invoker."""
    with read_only(engine) as conn:
        rows = conn.execute(text("""
            select c.relname, c.relkind::text, c.relowner::regrole::text, c.relrowsecurity,
                   c.relforcerowsecurity, coalesce(c.reloptions, '{}')::text[]
            from pg_class c
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
        """)).all()

    problems = []
    names = {row[0] for row in rows}
    if names != TABLES | VIEWS:
        problems.append(
            f'unexpected {sorted(names - TABLES - VIEWS)}, missing {sorted((TABLES | VIEWS) - names)}'
        )
    for name, kind, owner, rls, force_rls, options in rows:
        if owner != 'postgres':
            problems.append(f'{name} is owned by {owner}')
        if name in TABLES and (kind != 'r' or not rls or force_rls):
            problems.append(f'{name}: kind={kind} rls={rls} force_rls={force_rls}')
        if name in VIEWS and (kind != 'v' or 'security_invoker=true' not in options):
            problems.append(f'{name}: kind={kind} options={options}')
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', f'{len(rows)} relations')


def expected_privilege(relation: str, role: str, privilege: str) -> bool:
    if role != 'authenticated':
        return False
    if relation in READ_ONLY_TABLES | VIEWS:
        return privilege == 'SELECT'
    if relation == USER_STATE_TABLE:
        return privilege in ('SELECT', 'INSERT', 'UPDATE')
    return False


def check_privileges(engine: Engine) -> Check:
    """V2: anon holds nothing; authenticated reads data and writes only the user-state table."""
    with read_only(engine) as conn:
        rows = conn.execute(text("""
            select c.relname, r.rolname, p.priv, has_table_privilege(r.rolname, c.oid, p.priv)
            from pg_class c
            cross join (values ('anon'), ('authenticated')) as r(rolname)
            cross join unnest(cast(:privileges as text[])) as p(priv)
            where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
        """), {'privileges': PRIVILEGES}).all()

    wrong = [
        f'{role} {"has" if granted else "lacks"} {privilege} on {relation}'
        for relation, role, privilege, granted in rows
        if granted != expected_privilege(relation, role, privilege)
    ]
    return ('FAIL', '; '.join(wrong[:8])) if wrong else ('PASS', f'{len(rows)} combinations')


def check_policies(engine: Engine) -> Check:
    """V3: exactly the expected RLS policies, all for the authenticated role."""
    with read_only(engine) as conn:
        rows = conn.execute(text("""
            select schemaname, tablename, policyname, permissive, roles::text[], cmd,
                   coalesce(qual, '')
            from pg_policies where schemaname in ('public', 'storage')
        """)).all()

    expected = (
        {(t, 'authenticated read', 'PERMISSIVE', 'SELECT') for t in READ_ONLY_TABLES}
        | {(USER_STATE_TABLE, f'own rows {c.lower()}', 'PERMISSIVE', c)
           for c in ('SELECT', 'INSERT', 'UPDATE')}
        | {(t, 'no anonymous sessions', 'RESTRICTIVE', 'ALL')
           for t in READ_ONLY_TABLES | {USER_STATE_TABLE}}
    )
    actual = {(t, name, permissive, cmd) for schema, t, name, permissive, _, cmd, _ in rows
              if schema == 'public'}
    storage = [row for row in rows if row[0] == 'storage']

    problems = []
    if actual != expected:
        problems.append(f'unexpected {sorted(actual - expected)}, missing {sorted(expected - actual)}')
    problems += [f'{row[1]}.{row[2]} applies to {row[4]}' for row in rows if row[4] != ['authenticated']]
    if len(storage) != 1:
        problems.append(f'{len(storage)} storage policies, expected 1')
    else:
        _, table, _, _, _, cmd, qual = storage[0]
        if table != 'objects' or cmd != 'SELECT' or BUCKET not in qual or 'allow_any_operation' not in qual:
            problems.append(f'storage policy is not the signing-only one: {table} {cmd} {qual}')
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', f'{len(rows)} policies')


def check_default_privileges(engine: Engine) -> Check:
    """V4: new objects and functions are not exposed to the browser roles by default."""
    with read_only(engine) as conn:
        has_global_entry, public_can_execute = conn.execute(text("""
            select exists (select 1 from pg_default_acl d
                           where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
                             and d.defaclobjtype = 'f'),
                   exists (select 1 from pg_default_acl d, aclexplode(d.defaclacl) a
                           where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 0
                             and d.defaclobjtype = 'f' and a.grantee = 0)
        """)).one()
        schema_defaults = conn.execute(text("""
            select d.defaclobjtype::text, a.grantee::regrole::text
            from pg_default_acl d
            join pg_namespace n on n.oid = d.defaclnamespace, aclexplode(d.defaclacl) a
            where n.nspname = 'public' and d.defaclrole = 'postgres'::regrole
              and a.grantee in ('anon'::regrole, 'authenticated'::regrole)
        """)).all()
        callable_functions = conn.execute(text("""
            select p.oid::regprocedure::text
            from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.prorettype not in ('trigger'::regtype, 'event_trigger'::regtype)
              and (has_function_privilege('anon', p.oid, 'EXECUTE')
                   or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
        """)).scalars().all()

    problems = []
    if not has_global_entry or public_can_execute:
        problems.append('new functions are still executable by PUBLIC')
    if schema_defaults:
        grants = sorted({f'{kind}:{role}' for kind, role in schema_defaults})
        problems.append(f'schema defaults still grant to browser roles: {grants}')
    if callable_functions:
        problems.append(f'functions callable from the browser: {callable_functions}')
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', 'defaults are closed')


def check_data(engine: Engine) -> Check:
    """V5: the views return the rows they should, with a CLP price, a consistent age and total."""
    with read_only(engine) as conn:
        (base_rows, view_rows, legacy_rows, legacy_differs, kinds_without_row, missing_clp,
         bad_age_rows, bad_totals, history_ok) = conn.execute(text("""
            select (select count(*) from public.property_data),
                   (select count(*) from public.all_listings_v),
                   (select count(*) from public.listings_v),
                   -- Migration 010. listings_v holds the rent apartments, each once, and no
                   -- other listing: the ids that are in one of the two and not in the other.
                   (select count(*) from (
                      (select id from public.listings_v
                       except all
                       select id from public.property_data
                        where operation = 'rent' and property_type = 'apartment')
                      union all
                      (select id from public.property_data
                        where operation = 'rent' and property_type = 'apartment'
                       except all
                       select id from public.listings_v)) one_side_only),
                   -- Every stored kind has its row in listing_kinds. Without it the listings
                   -- of that kind have no first day in all_listings_v, and the reader of pages
                   -- never asks for theirs.
                   (select count(*) from (select distinct operation, property_type
                                            from public.property_data) stored
                     where not exists (select 1 from public.listing_kinds k
                                        where k.operation = stored.operation
                                          and k.property_type = stored.property_type)),
                   (select count(*) from public.all_listings_v where price_clp is null),
                   (select count(*) from public.all_listings_v
                     where (listed_date_source = 'unknown') <> (days_on_market is null)
                        or days_on_market < 0),
                   -- Migrations 008 and 010. The stored fee of a rent counts from 0.02 to 0.50
                   -- of the rent, and no fee counts for a sale. The total is the price plus
                   -- the fee that counts, so a sale's total is its price, and the total per m2
                   -- is worked out from the price before it is rounded, as the view does.
                   -- While no fee is stored the first two prove little: run this again after
                   -- `python -m portal_inmobiliario.listing_details --without-fee --max-pages N`.
                   (select count(*) from public.all_listings_v v
                     join public.property_data p on p.id = v.id
                     cross join public.current_rates_v r
                     where v.common_expenses_clp is distinct from
                             (case when p.operation = 'rent'
                                    and p.common_expenses_clp
                                        between 0.02 * v.price_clp and 0.50 * v.price_clp
                                   then p.common_expenses_clp end)
                        or v.total_clp is distinct from
                             v.price_clp + coalesce(v.common_expenses_clp, 0)
                        or v.total_clp_per_m2 is distinct from
                             round(((case p.currency when 'CLP' then p.price
                                                     when 'CLF' then p.price * r.uf_clp
                                                     when 'USD' then p.price * r.usd_clp
                                     end)::numeric
                                    + coalesce(v.common_expenses_clp, 0)) / v.area_m2)),
                   (select count(*) from public.price_history_v)
                     = (select count(*) from public.property_history)
        """)).one()
        sources = conn.execute(text("""
            select listed_date_source, count(*) from public.all_listings_v
            where is_active group by 1
        """)).all()
        rates = conn.execute(text("""
            select uf_clp, usd_clp, today_cl - uf_date, today_cl - usd_date, tracking_start_date
            from public.current_rates_v
        """)).all()

    problems = []
    if base_rows != view_rows:
        problems.append(f'all_listings_v has {view_rows} rows, property_data has {base_rows}')
    if legacy_differs:
        problems.append(
            f'listings_v and the rent apartments of property_data differ in {legacy_differs} ids'
        )
    if kinds_without_row:
        problems.append(f'{kinds_without_row} stored kinds without a row in listing_kinds')
    if missing_clp:
        problems.append(f'{missing_clp} listings without a CLP price')
    if bad_age_rows:
        problems.append(f'{bad_age_rows} listings with an inconsistent age')
    if bad_totals:
        problems.append(f'{bad_totals} listings whose common expenses or total break the rule')
    if not history_ok:
        problems.append('price_history_v and property_history differ in row count')
    if len(rates) != 1:
        problems.append(f'current_rates_v returned {len(rates)} rows')
    else:
        uf_clp, usd_clp, uf_age, usd_age, tracking_start = rates[0]
        if uf_clp is None or usd_clp is None or tracking_start is None:
            problems.append(
                'current_rates_v has nulls (run python -m portal_inmobiliario.exchange_rates)'
            )
        elif uf_age > 7 or usd_age > 7:
            problems.append(f'stale rates: UF {uf_age} days old, USD {usd_age} days old')
    detail = (
        f'{view_rows} listings, {legacy_rows} of them in listings_v; '
        f'listing date source {dict(map(tuple, sources))}'
    )
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', detail)


def check_roles(engine: Engine) -> Check:
    """V6: what each kind of session actually sees, simulated inside rolled-back transactions."""
    problems = []
    listing_views = ('all_listings_v', 'listings_v')
    joined_tables = ('listing_kinds', 'property_pages')
    # all_listings_v runs with the reader's rights. Without the policies of listing_kinds and
    # property_pages a signed-in user would get every row, with these columns empty; the two
    # counts of rows see it also while no listing has such a column filled (a table without a
    # row counts the same for both: the one of pages says something from its first page on).
    joined_figures = text("""
        select count(cover_id) as covers, count(page_read_at) as pages_read,
               count(*) filter (where listed_date_source <> 'unknown') as dated,
               (select count(*) from public.listing_kinds) as kinds,
               (select count(*) from public.property_pages) as pages
        from public.all_listings_v
    """)

    for view in listing_views:
        with read_only(engine) as conn:
            conn.execute(text('set local role anon'))
            try:
                conn.execute(text(f'select count(*) from public.{view}'))
                problems.append(f'anon can read {view}')
            except DBAPIError as e:
                if not is_permission_denied(e):
                    raise

    # The owner's readings and the signed-in user's come from one snapshot: a page or a sync
    # committed between the two would read as rows that only one of them sees.
    with read_only(engine, one_snapshot=True) as conn:
        expected_listings = conn.execute(text('select count(*) from public.property_data')).scalar_one()
        expected_rent_apartments = conn.execute(text("""
            select count(*) from public.property_data
            where operation = 'rent' and property_type = 'apartment'
        """)).scalar_one()
        expected_history = conn.execute(text('select count(*) from public.property_history')).scalar_one()
        expected_figures = dict(conn.execute(joined_figures).mappings().one())

        conn.execute(text('set local role authenticated'))
        set_claims(conn, sub=TEST_USER_ID)
        listings = conn.execute(text('select count(*) from public.all_listings_v')).scalar_one()
        rent_apartments = conn.execute(text('select count(*) from public.listings_v')).scalar_one()
        history = conn.execute(text('select count(*) from public.price_history_v')).scalar_one()
        other_users = conn.execute(text('select count(*) from public.user_listing_state')).scalar_one()
        figures = dict(conn.execute(joined_figures).mappings().one())
        if listings != expected_listings or history != expected_history:
            problems.append(f'a signed-in user sees {listings} listings and {history} history rows')
        if rent_apartments != expected_rent_apartments:
            problems.append(
                f'a signed-in user sees {rent_apartments} rows in listings_v, '
                f'not the {expected_rent_apartments} rent apartments'
            )
        if figures != expected_figures:
            problems.append(
                f'a signed-in user reads {figures} from all_listings_v and the two tables it '
                f'joins, the owner {expected_figures}'
            )
        if other_users:
            problems.append(f'a signed-in user sees {other_users} rows of other users')

    with read_only(engine) as conn:
        conn.execute(text('set local role authenticated'))
        set_claims(conn, sub=TEST_USER_ID, is_anonymous=True)
        for relation in listing_views + joined_tables:
            visible = conn.execute(text(f'select count(*) from public.{relation}')).scalar_one()
            if visible:
                problems.append(f'an anonymous session sees {visible} rows of {relation}')

    return ('FAIL', '; '.join(problems)) if problems else ('PASS', 'anon, signed-in and anonymous sessions')


def check_api() -> Check:
    """V7: sign-ups are closed, and the publishable key alone reads nothing."""
    web_env = dotenv_values(WEB_ENV_FILE)
    url = os.getenv('SUPABASE_URL') or web_env.get('VITE_SUPABASE_URL')
    key = os.getenv('SUPABASE_PUBLISHABLE_KEY') or web_env.get('VITE_SUPABASE_PUBLISHABLE_KEY')
    if not url or not key:
        return 'SKIP', 'no publishable key (set VITE_SUPABASE_PUBLISHABLE_KEY in web/.env.local)'
    url = url.rstrip('/')
    headers = {'apikey': key}

    problems = []
    settings = requests.get(f'{url}/auth/v1/settings', headers=headers, timeout=REQUEST_TIMEOUT)
    if not settings.ok:
        problems.append(f'auth settings returned HTTP {settings.status_code}')
    else:
        body = settings.json()
        if body.get('disable_signup') is not True:
            problems.append('sign-ups are still open')
        if body.get('external', {}).get('anonymous_users') is not False:
            problems.append('anonymous sign-ins are enabled')

    for relation in ('all_listings_v', 'listings_v', 'property_data'):
        response = requests.get(
            f'{url}/rest/v1/{relation}', params={'select': 'id', 'limit': 1},
            headers=headers, timeout=REQUEST_TIMEOUT,
        )
        try:
            code = response.json().get('code')
        except (ValueError, AttributeError):
            code = None
        if response.status_code not in (401, 403) or code != PERMISSION_DENIED:
            problems.append(f'{relation} without login returned HTTP {response.status_code} ({code})')
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', 'sign-ups closed; no anonymous reads')


def check_first_request(engine: Engine) -> Check:
    """How long each mode's first request takes for a signed-in user: a page and the count."""
    # What the API runs for it: the first page by id, as JSON, and the exact count, in one
    # statement. Only two numbers and the size of the JSON travel back.
    request = text("""
        with page as (
            select * from public.all_listings_v
            where delisted_at is null and operation = :mode
            order by id limit :page_size
        )
        select (select count(*) from public.all_listings_v
                 where delisted_at is null and operation = :mode) as listed,
               count(*) as in_page,
               length(coalesce(json_agg(page), '[]')::text) as json_size
        from page
    """)
    timings, problems = [], []
    for mode in MODES:
        with read_only(engine) as conn:
            conn.execute(text('set local role authenticated'))
            set_claims(conn, sub=TEST_USER_ID)
            conn.execute(text(f"set local statement_timeout = '{API_STATEMENT_TIMEOUT}'"))
            began = time.perf_counter()
            listed, in_page, json_size = conn.execute(
                request, {'mode': mode, 'page_size': PAGE_SIZE}
            ).one()
            seconds = time.perf_counter() - began
        timings.append(
            f'{mode} {in_page} of {listed} listed, {json_size / 1000:.0f} kB, {seconds * 1000:.0f} ms'
        )
        if seconds > FIRST_REQUEST_LIMIT:
            problems.append(f'{mode} took {seconds:.1f} s, over the {FIRST_REQUEST_LIMIT:g} s allowed')
    detail = '; '.join(timings) + ' (as a signed-in user, measured from this computer)'
    return ('FAIL', '; '.join(problems + [detail])) if problems else ('PASS', detail)


def report_kinds(engine: Engine) -> Check:
    """Per kind: what is listed, the sync's newest write, and how far the pages are read."""

    def when(moment: datetime | None) -> str:
        return f'{moment:%Y-%m-%d %H:%M:%S}' if moment else 'none'

    with read_only(engine) as conn:
        # "waiting" is the queue of the page reader with its first load included
        # (listing_details.py): never asked, failed and due again after three days, or gone
        # and seen by a sync since. After three runs in a row a page is left alone.
        kinds = conn.execute(text("""
            select operation, property_type,
                   count(*) filter (where listed) as listed,
                   max(last_seen_at) as newest_last_seen_at,
                   count(*) filter (where listed and status = 'read') as pages_read,
                   count(*) filter (where listed and status = 'gone') as gone,
                   count(*) filter (where listed and status = 'failed') as failed,
                   count(*) filter (where listed and (
                       status is null
                       or (status = 'failed' and attempts < 3
                           and checked_at < now_cl - interval '3 days')
                       or (status = 'gone' and attempts < 3 and last_seen_at > checked_at)
                   )) as waiting,
                   count(*) filter (where listed and status in ('failed', 'gone')
                                          and attempts >= 3) as left_alone
            from (
                select p.operation, p.property_type, p.last_seen_at,
                       p.delisted_at is null as listed,
                       g.status, g.attempts, g.checked_at, r.now_cl
                from public.property_data p
                cross join public.current_rates_v r
                left join public.property_pages g on g.property_id = p.id
            ) pages
            group by operation, property_type
            order by operation, property_type
        """)).mappings().all()
        now_cl, newest_page = conn.execute(text("""
            select (select now_cl from public.current_rates_v),
                   (select max(checked_at) from public.property_pages)
        """)).one()

    # The two times say whether a run is writing: read them before a migration.
    lines = [f'at {when(now_cl)}, newest property_pages.checked_at {when(newest_page)}']
    lines += [
        f'{kind["operation"]}-{kind["property_type"]}: {kind["listed"]} listed, '
        f'newest last_seen_at {when(kind["newest_last_seen_at"])}; pages of the listed: '
        f'{kind["pages_read"]} read, {kind["gone"]} gone, {kind["failed"]} failed, '
        f'{kind["waiting"]} waiting, {kind["left_alone"]} left alone'
        for kind in kinds
    ]
    return 'INFO', '\n     '.join(lines)


def check_writes(engine: Engine) -> Check:
    """V8: a user can write only their own rows. Everything is rolled back."""
    with engine.connect() as conn:
        transaction = conn.begin()
        try:
            users = conn.execute(text('select id::text from auth.users order by created_at')).scalars().all()
            if not users:
                return 'SKIP', 'no user exists yet (create it in the dashboard)'
            owner, stranger = users[0], str(uuid.uuid4())
            # Listings the user has not marked yet, so the test insert cannot hit a real row.
            listings = conn.execute(text("""
                select p.id from public.property_data p
                where not exists (
                    select 1 from public.user_listing_state s
                    where s.user_id = cast(:owner as uuid) and s.property_id = p.id
                )
                order by p.id limit 2
            """), {'owner': owner}).scalars().all()
            if len(listings) < 2:
                return 'SKIP', 'fewer than two listings without a state row of the user'
            first, second = listings
            problems = []

            conn.execute(text('set local role authenticated'))
            set_claims(conn, sub=owner)
            inserted = conn.execute(text("""
                insert into public.user_listing_state (property_id, status) values (:id, 'favorite')
            """), {'id': first}).rowcount
            updated = conn.execute(text("""
                update public.user_listing_state set note = 'x' where property_id = :id
            """), {'id': first}).rowcount
            status = conn.execute(text("""
                select status from public.user_listing_state where property_id = :id
            """), {'id': first}).scalar_one()
            if (inserted, updated, status) != (1, 1, 'favorite'):
                problems.append(f'own rows: inserted {inserted}, updated {updated}, status {status}')

            set_claims(conn, sub=stranger)
            visible = conn.execute(text('select count(*) from public.user_listing_state')).scalar_one()
            hijacked = conn.execute(text("update public.user_listing_state set note = 'hack'")).rowcount
            if visible or hijacked:
                problems.append(f'another user sees {visible} rows and updated {hijacked}')
            denied_writes: list[tuple[str, str, dict]] = [
                ('insert for another user',
                 'insert into public.user_listing_state (user_id, property_id) values (:user, :id)',
                 {'user': owner, 'id': second}),
                ('delete', 'delete from public.user_listing_state', {}),
            ]
            for label, statement, parameters in denied_writes:
                try:
                    with conn.begin_nested():
                        conn.execute(text(statement), parameters)
                    problems.append(f'{label} was allowed')
                except DBAPIError as e:
                    if not is_permission_denied(e):
                        raise
            return ('FAIL', '; '.join(problems)) if problems else ('PASS', 'own rows only; no deletes')
        finally:
            transaction.rollback()


def check_insert_without_a_kind(engine: Engine) -> Check:
    """V9: whether a pipeline that names no kind can still insert. Rolled back.

    The one from before the kinds can while the two columns have a default, and cannot once
    migration 011 takes it away: it knows one kind, and would end every listing of the others.
    """
    listing = dict.fromkeys([*DATA_COLUMNS, 'inserted_at']) | {
        'id': f'TEST-{uuid.uuid4()}', 'title': 'x', 'price': 1, 'currency': 'CLP', 'url': 'x',
        'hash': 'x', 'inserted_at': datetime(2026, 1, 1),
    }
    with engine.connect() as conn:
        transaction = conn.begin()
        try:
            defaults = conn.execute(text("""
                select count(column_default) from information_schema.columns
                where table_schema = 'public' and table_name = 'property_data'
                  and column_name in ('operation', 'property_type')
            """)).scalar_one()
            try:
                conn.execute(insert(properties).values(listing))
                refused = False
            except DBAPIError as e:
                if getattr(e.orig, 'pgcode', None) != NOT_NULL_VIOLATION:
                    raise
                refused = True
        finally:
            transaction.rollback()

    if (defaults, refused) == (2, False):
        return 'PASS', 'the kind has a default (before migration 011): such an insert works'
    if (defaults, refused) == (0, True):
        return 'PASS', 'the kind has no default (after migration 011): such an insert is refused'
    return 'FAIL', f'{defaults} of the 2 columns have a default, and the insert was ' + (
        'refused' if refused else 'accepted')


def run(name: str, check: Callable[[], Check]) -> bool:
    """Run one check, log its result, and return False only if it failed."""
    try:
        status, detail = check()
    except Exception as e:  # a broken check is a failed check, and the others still run
        status, detail = 'FAIL', f'{type(e).__name__}: {str(e).splitlines()[0]}'
    logger.info('%-4s %s: %s', status, name, detail)
    return status != 'FAIL'


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--write-checks', action='store_true',
                        help='also run the DML checks (always rolled back)')
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format='%(message)s')
    load_dotenv(ENV_FILE)
    engine = get_engine()

    checks: list[tuple[str, Callable[[], Check]]] = [
        ('V1 objects', lambda: check_objects(engine)),
        ('V2 privileges', lambda: check_privileges(engine)),
        ('V3 policies', lambda: check_policies(engine)),
        ('V4 default privileges', lambda: check_default_privileges(engine)),
        ('V5 data', lambda: check_data(engine)),
        ('V6 roles', lambda: check_roles(engine)),
        ('V7 API', check_api),
        ('First request', lambda: check_first_request(engine)),
    ]
    if args.write_checks:
        checks += [
            ('V8 writes', lambda: check_writes(engine)),
            ('V9 insert without a kind', lambda: check_insert_without_a_kind(engine)),
        ]
    checks.append(('Kinds', lambda: report_kinds(engine)))

    results = [run(name, check) for name, check in checks]
    if not all(results):
        sys.exit(1)


if __name__ == '__main__':
    main()

"""Check that the database exposes to the browser exactly what the web app needs, and no more.

    python scripts/verify_db.py                  read-only checks (V1 to V7)
    python scripts/verify_db.py --write-checks   also V8: per-user writes inside a transaction
                                                 that is always rolled back (needs the real
                                                 user to exist)

Prints PASS, FAIL or SKIP per check and exits with 1 if any check fails.
"""
import argparse
import json
import logging
import os
import sys
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager

import requests
from dotenv import dotenv_values, load_dotenv
from sqlalchemy import Connection, Engine, text
from sqlalchemy.exc import DBAPIError

from portal_inmobiliario.database import get_engine
from portal_inmobiliario.paths import ENV_FILE, WEB_ENV_FILE

logger = logging.getLogger(__name__)

TABLES = {
    'property_data', 'property_history', 'property_pictures',
    'exchange_rates', 'schema_migrations', 'user_listing_state',
    'geo_locations',  # not read by the web app yet: RLS on, nothing granted
    'search_runs',
}
VIEWS = {'current_rates_v', 'listings_v', 'price_history_v'}
READ_ONLY_TABLES = {
    'property_data', 'property_history', 'property_pictures', 'exchange_rates', 'search_runs',
}
USER_STATE_TABLE = 'user_listing_state'
PRIVILEGES = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN']
BUCKET = 'property-pictures'
PERMISSION_DENIED = '42501'
REQUEST_TIMEOUT = 15
TEST_USER_ID = '00000000-0000-0000-0000-000000000001'  # does not exist; only used as a JWT subject

Check = tuple[str, str]  # (status, detail)


@contextmanager
def read_only(engine: Engine) -> Iterator[Connection]:
    """A transaction that cannot write and is always rolled back."""
    with engine.connect() as conn:
        transaction = conn.begin()
        conn.execute(text('set transaction read only'))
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
    """V5: the views return every row, with a CLP price, a consistent listing age and total."""
    with read_only(engine) as conn:
        base_rows, view_rows, missing_clp, bad_age_rows, bad_totals, history_ok = conn.execute(text("""
            select (select count(*) from public.property_data),
                   (select count(*) from public.listings_v),
                   (select count(*) from public.listings_v where price_clp is null),
                   (select count(*) from public.listings_v
                     where (listed_date_source = 'unknown') <> (days_on_market is null)
                        or days_on_market < 0),
                   -- Migration 008. The stored fee counts from 0.02 to 0.50 of the rent, the
                   -- total is the rent plus the fee that counts, and the total per m2 is
                   -- worked out from the rent before it is rounded, as the view does. While
                   -- no fee is stored the first two prove little: run this again after
                   -- `python -m portal_inmobiliario.listing_details --common-expenses`.
                   (select count(*) from public.listings_v v
                     join public.property_data p on p.id = v.id
                     cross join public.current_rates_v r
                     where v.common_expenses_clp is distinct from
                             (case when p.common_expenses_clp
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
            select listed_date_source, count(*) from public.listings_v where is_active group by 1
        """)).all()
        rates = conn.execute(text("""
            select uf_clp, usd_clp, today_cl - uf_date, today_cl - usd_date, tracking_start_date
            from public.current_rates_v
        """)).all()

    problems = []
    if base_rows != view_rows:
        problems.append(f'listings_v has {view_rows} rows, property_data has {base_rows}')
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
    detail = f'{view_rows} listings; listing date source {dict(map(tuple, sources))}'
    return ('FAIL', '; '.join(problems)) if problems else ('PASS', detail)


def check_roles(engine: Engine) -> Check:
    """V6: what each kind of session actually sees, simulated inside rolled-back transactions."""
    problems = []

    with read_only(engine) as conn:
        expected_listings = conn.execute(text('select count(*) from public.property_data')).scalar_one()
        expected_history = conn.execute(text('select count(*) from public.property_history')).scalar_one()

    with read_only(engine) as conn:
        conn.execute(text('set local role anon'))
        try:
            conn.execute(text('select count(*) from public.listings_v'))
            problems.append('anon can read listings_v')
        except DBAPIError as e:
            if not is_permission_denied(e):
                raise

    with read_only(engine) as conn:
        conn.execute(text('set local role authenticated'))
        set_claims(conn, sub=TEST_USER_ID)
        listings = conn.execute(text('select count(*) from public.listings_v')).scalar_one()
        history = conn.execute(text('select count(*) from public.price_history_v')).scalar_one()
        other_users = conn.execute(text('select count(*) from public.user_listing_state')).scalar_one()
        if listings != expected_listings or history != expected_history:
            problems.append(f'a signed-in user sees {listings} listings and {history} history rows')
        if other_users:
            problems.append(f'a signed-in user sees {other_users} rows of other users')

    with read_only(engine) as conn:
        conn.execute(text('set local role authenticated'))
        set_claims(conn, sub=TEST_USER_ID, is_anonymous=True)
        visible = conn.execute(text('select count(*) from public.listings_v')).scalar_one()
        if visible:
            problems.append(f'an anonymous session sees {visible} listings')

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

    for relation in ('listings_v', 'property_data'):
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
    ]
    if args.write_checks:
        checks.append(('V8 writes', lambda: check_writes(engine)))

    results = [run(name, check) for name, check in checks]
    if not all(results):
        sys.exit(1)


if __name__ == '__main__':
    main()

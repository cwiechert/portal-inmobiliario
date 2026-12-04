-- 1. RLS on every table (explicit, although the ensure_rls event trigger already does it).
alter table public.exchange_rates     enable row level security;
alter table public.schema_migrations  enable row level security;
alter table public.user_listing_state enable row level security;

-- 2. Reset: the browser roles hold nothing (also removes TRUNCATE and MAINTAIN, which RLS does not cover).
revoke all on table
  public.property_data, public.property_history, public.property_pictures,
  public.exchange_rates, public.schema_migrations, public.user_listing_state,
  public.current_rates_v, public.listings_v, public.price_history_v
from public, anon, authenticated;

-- 3. Signed-in users: read-only on data, insert and update on their own state rows.
grant select on table
  public.property_data, public.property_history, public.property_pictures, public.exchange_rates,
  public.current_rates_v, public.listings_v, public.price_history_v
to authenticated;
grant select, insert, update on table public.user_listing_state to authenticated;

-- 4. Read policies (the pipeline connects as postgres: table owner with BYPASSRLS, unaffected).
drop policy if exists "authenticated read" on public.property_data;
create policy "authenticated read" on public.property_data
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.property_history;
create policy "authenticated read" on public.property_history
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.property_pictures;
create policy "authenticated read" on public.property_pictures
  for select to authenticated using (true);

drop policy if exists "authenticated read" on public.exchange_rates;
create policy "authenticated read" on public.exchange_rates
  for select to authenticated using (true);

-- 5. Own-row policies for the per-user table.
drop policy if exists "own rows select" on public.user_listing_state;
create policy "own rows select" on public.user_listing_state
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own rows insert" on public.user_listing_state;
create policy "own rows insert" on public.user_listing_state
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "own rows update" on public.user_listing_state;
create policy "own rows update" on public.user_listing_state
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- 6. Defence in depth: an anonymous sign-in is also "authenticated"; it must see nothing.
drop policy if exists "no anonymous sessions" on public.property_data;
create policy "no anonymous sessions" on public.property_data
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.property_history;
create policy "no anonymous sessions" on public.property_history
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.property_pictures;
create policy "no anonymous sessions" on public.property_pictures
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.exchange_rates;
create policy "no anonymous sessions" on public.exchange_rates
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

drop policy if exists "no anonymous sessions" on public.user_listing_state;
create policy "no anonymous sessions" on public.user_listing_state
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

notify pgrst, 'reload schema';

-- Rollback: drop the twelve policies and
--   revoke all on table <the nine objects> from authenticated;   (back to "RLS on, nothing readable")

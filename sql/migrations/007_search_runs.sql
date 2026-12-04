-- The rectangle each pipeline run searched. search_runs is created by database.py and written by
-- scripts/fetch_data.py; the web app draws the latest run's rectangle on its map.

-- Signed-in users may read it, like the other listing data (same policies as 004).
alter table public.search_runs enable row level security;
revoke all on table public.search_runs from public, anon, authenticated;
grant select on table public.search_runs to authenticated;

drop policy if exists "authenticated read" on public.search_runs;
create policy "authenticated read" on public.search_runs
  for select to authenticated using (true);

drop policy if exists "no anonymous sessions" on public.search_runs;
create policy "no anonymous sessions" on public.search_runs
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

notify pgrst, 'reload schema';

-- Rollback:
--   drop policy "authenticated read" on public.search_runs;
--   drop policy "no anonymous sessions" on public.search_runs;
--   revoke all on table public.search_runs from authenticated;
-- To remove the table as well: remove search_runs and record_search_run from database.py and
-- the call in scripts/fetch_data.py, then
--   drop table public.search_runs;

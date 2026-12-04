-- Future objects created by postgres are no longer exposed to the browser roles by default.

-- 1. Functions: Postgres grants EXECUTE to PUBLIC on every new function unless the GLOBAL default
--    says otherwise. A per-schema default can only add privileges, so this must be global.
alter default privileges for role postgres revoke execute on functions from public;

-- 2. The per-schema defaults this project was created with.
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;

-- 3. Helper installed under the old defaults (event-trigger function, not callable through the API).
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- Rollback:
--   alter default privileges for role postgres grant execute on functions to public;
--   alter default privileges for role postgres in schema public grant all on tables    to anon, authenticated;
--   alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
--   alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;

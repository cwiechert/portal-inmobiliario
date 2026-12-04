-- Zoning blocks. geo_locations is created by database.py and loaded by import_geo_data.py.

-- 1. Each listing points at the block its coordinates fall in (set by locations.py). Removing a
--    block clears the reference instead of blocking the import.
alter table public.property_data
  add column if not exists location_id text
  references public.geo_locations (block_id) on delete set null;

create index if not exists ix_property_data_location_id on public.property_data (location_id);

-- 2. Nothing in the web app reads the blocks yet, so the browser roles get no access. When a
--    feature needs them, a later migration adds "grant select" and the two read policies used
--    in 004. The revoke also removes what the table received if it was created before 001.
alter table public.geo_locations enable row level security;
revoke all on table public.geo_locations from public, anon, authenticated;

notify pgrst, 'reload schema';

-- Rollback:
--   drop index public.ix_property_data_location_id;
--   alter table public.property_data drop column location_id;
-- To remove the blocks as well: remove geo_locations and location_id from database.py, then
--   drop table public.geo_locations;

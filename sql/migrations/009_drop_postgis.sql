-- PostGIS was enabled in the dashboard, in schema public, and nothing uses it: the zoning blocks
-- keep their shapes as GeoJSON in jsonb, and no column or function of the project has one of its
-- types. In schema public its objects are reachable through the API with the publishable key:
-- anon and authenticated could write to spatial_ref_sys, which has no RLS, and call its
-- functions. That also kept V1, V2 and V4 of scripts/verify_db.py failing.

-- No "cascade": if anything had come to depend on the extension, this fails and drops nothing.
drop extension if exists postgis;

notify pgrst, 'reload schema';

-- Rollback (in a schema the API does not expose, never in public):
--   create extension if not exists postgis with schema extensions;

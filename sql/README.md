# SQL migrations

Objects the web app needs and the pipeline does not write: grants, RLS policies, views and the
per-user table. Tables written by Python (`exchange_rates`, `schema_migrations`, `geo_locations`
and the three `property_*` tables) are defined in `src/portal_inmobiliario/database.py`, not here.

## Rules

- One file per change, named `NNN_name.sql`. Never edit a file that has been applied: add a new
  one. `python scripts/migrate.py --status` warns when an applied file changed.
- Apply with `python scripts/migrate.py`, then check with `python scripts/verify_db.py`.
- Do not run `scripts/migrate.py` while a pipeline run is in progress: the "Daily sync" workflow
  (scheduled or started by hand) or a local `python scripts/fetch_data.py`. DDL waits at most
  half a second for a lock and then fails cleanly, so run it again later. That timeout protects
  the migration; the rule is what protects the pipeline run.
- A view change is a new migration with `drop view`, `create view` and the grants from 004 again.

## Files

| File | What it does |
|---|---|
| `001_default_privileges.sql` | New tables, sequences and functions are no longer granted to the browser roles by default |
| `002_user_listing_state.sql` | Per-user favorite / discarded / note |
| `003_views.sql` | `current_rates_v`, `listings_v`, `price_history_v` |
| `004_grants_and_policies.sql` | `anon` gets nothing; `authenticated` reads data and writes its own state rows |
| `005_storage_policy.sql` | Signed-in users may sign picture URLs, nothing else |
| `006_geo_locations.sql` | `property_data.location_id` points at a zoning block; the blocks table stays closed to the browser roles |
| `007_search_runs.sql` | Signed-in users may read `search_runs`, the rectangle each pipeline run searched |
| `008_common_expenses.sql` | `property_data.common_expenses_clp`, the building fees as the listing's page states them; `listings_v` again, with `common_expenses_clp` (only a fee from 2% to 50% of the rent), `total_clp` and `total_clp_per_m2` at the end |
| `009_drop_postgis.sql` | Removes the PostGIS extension, which nothing used and which sat in schema `public`, open to the browser roles |

## Rollback

Roll back in reverse order (009, 008, 007, 006, 005, 004, 003, 002, 001) with the statements in the
comment at the end of each file. After each one:

```sql
delete from public.schema_migrations where version = 'NNN';
```

Before rolling back 002, run `python scripts/export_user_state.py`: dropping the table loses
favorites and notes.

Rolling back 008 loses the stored building fees, and the code that writes or reads them has to
go first: the pipeline's, and the count of the 008 rule in `scripts/verify_db.py` (see the
comment at the end of the file).

Dropping `exchange_rates` takes three steps, in this order:

1. Roll back 003 (the views depend on the table).
2. Remove the table from `src/portal_inmobiliario/database.py` and the calls from
   `scripts/fetch_data.py`.
3. `drop table public.exchange_rates;`

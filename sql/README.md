# SQL migrations

Objects the web app needs and the pipeline does not write: grants, RLS policies, views and the
per-user table. Tables written by Python (`exchange_rates`, `schema_migrations`, `geo_locations`,
`search_runs`, `listing_kinds` and the three `property_*` tables) are defined in
`src/portal_inmobiliario/database.py`, not here.

## Rules

- One file per change, named `NNN_name.sql`. Never edit a file that has been applied: add a new
  one. `python scripts/migrate.py --status` warns when an applied file changed.
- Apply with `python scripts/migrate.py`, then check with `python scripts/verify_db.py`.
- Do not run `scripts/migrate.py` while a pipeline run is in progress: the "Daily sync" workflow
  (scheduled or started by hand), a local `python scripts/fetch_data.py`, or a reading of pages
  (`python -m portal_inmobiliario.listing_details`). DDL waits at most
  half a second for a lock and then fails cleanly, so run it again later. That timeout protects
  the migration; the rule is what protects the pipeline run.
- A view change is a new migration that creates the view under another name, compares it with
  the one in use (`except all` both ways on the columns they share; a difference raises, and the
  file is rolled back), and only then `drop view`, `alter view ... rename to` and the grants from
  004 again. 010 is the example.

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
| `010_kinds_and_pages.sql` | `property_data.operation` and `property_type` (a listing's kind; they default to `rent` and `apartment` until 011) and `cover_id` (the cover on the portal's picture server); signed-in users may read `listing_kinds` and `property_pages`; `listings_v` again, with the rent apartments only, proved equal to the view it replaces; `all_listings_v`, every kind, proved equal to it in the 39 columns they share |
| `011_kinds_required.sql` | `operation` and `property_type` lose their default, so a pipeline from before the kinds cannot write any more; fills `cover_id` where only the stored picture tells the cover |
| `012_stored_pictures_unread.sql` | `all_listings_v` again, its cover from `property_data` alone, proved equal to the view it replaces (columns in the catalog, rows, and rows as JSON); drops `listings_v`; closes `property_pictures` to the browser roles. The storage policy of 005 is deleted in the dashboard (Storage, Policies): `postgres` cannot drop it any more |
| `013_drop_property_pictures.sql` | Drops `property_pictures`, the list of the pictures that were stored once. Applied after `database.py` on `main` stopped declaring it; the empty bucket is then deleted in the dashboard |

## A new database

`database.py` no longer declares `property_pictures`, which 003, 004, 008, 010, 011 and 012 name,
and an applied file is never edited. So make the table by hand before the first
`python scripts/migrate.py`; 013 drops it at the end:

```sql
create table public.property_pictures (
  property_id text not null, position integer not null, source_id text not null,
  storage_path text not null, content_type text not null, size_bytes integer not null,
  downloaded_at timestamp not null, primary key (property_id, position)
);
```

Nobody has made a new database since then. Expect 005 to fail as well: its policy is on
`storage.objects`, which is no longer `postgres`'s to change.

## Rollback

013 cannot be rolled back: the rows it drops are nowhere else, and the files they named were
deleted before it. Roll the others back in reverse order (011, 010, 009, 008, 007, 006, 005, 004,
003, 002, 001) with the statements in the comment at the end of each file. After each one:

```sql
delete from public.schema_migrations where version = 'NNN';
```

Before rolling back 002, run `python scripts/export_user_state.py`: dropping the table loses
favorites and notes.

Rolling back 008 loses the stored building fees, and the code that writes or reads them has to
go first: the pipeline's, and the count of the 008 rule in `scripts/verify_db.py` (see the
comment at the end of the file).

012 could only be rolled back before 013: what it brings back reads `property_pictures`.

Rolling back 011 is possible only while every stored listing is a rent of an apartment.

Rolling back 010 loses the pages read (they can be read again), and what reads `all_listings_v`
has to go first: the deployed web app back on the deployment before it, the Python that came
with it reverted, and `scripts/verify_db.py` as it was before the file. It is possible only
until the pipeline writes the three columns (see the comment at the end of the file).

Dropping `exchange_rates` takes three steps, in this order:

1. Roll back 003 (the views depend on the table).
2. Remove the table from `src/portal_inmobiliario/database.py` and the calls from
   `scripts/fetch_data.py`.
3. `drop table public.exchange_rates;`

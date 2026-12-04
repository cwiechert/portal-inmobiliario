# portal-inmobiliario

Rental listings from Portal Inmobiliario (north-east Santiago), scraped into Supabase,
plus a private web app to explore them on a map.

## Layout

```
├── src/portal_inmobiliario/   Python code that is imported
│   ├── scraper.py             search the portal and clean the listings
│   ├── database.py            tables, connection, sync and price history
│   ├── listing_details.py     cover pictures and publication date
│   ├── exchange_rates.py      daily UF and dollar values
│   ├── locations.py           zoning block of each listing
│   └── paths.py               folders of this repository used by the code
├── scripts/                   Python commands that are run
│   ├── fetch_data.py          the daily run (GitHub Actions)
│   ├── import_geo_data.py     load the zoning blocks in data/geo/
│   ├── migrate.py             apply the SQL migrations
│   ├── verify_db.py           check what the browser roles can reach
│   └── export_user_state.py   back up favorites and notes
├── sql/migrations/            views, grants and policies for the web app (see sql/README.md)
├── data/geo/                  zoning blocks, one GeoJSON file per commune
├── docs/                      design of the web app
├── web/                       the React app (Vite), deployed on Vercel
└── .github/workflows/         the pipeline as a GitHub Actions job (paused, see below)
```

## Setup

Python 3.13.

```
pip install -r requirements.txt
```

This installs the pinned dependencies and the project itself in editable mode, so
`import portal_inmobiliario` works from scripts and notebooks and code changes need no reinstall.

Then create a `.env` file in the repository root (it is ignored by git) with three values:
`DATABASE_URL` (the Supabase session pooler connection string), `SUPABASE_URL` and
`SUPABASE_SECRET_KEY`. In GitHub Actions the same three names are repository secrets.

## Commands

Run them from any folder; paths are resolved from the repository.

| Command | What it does |
|---|---|
| `python scripts/fetch_data.py` | Full daily run: scrape, sync, exchange rates, pictures, zoning blocks |
| `python scripts/migrate.py --status` | List applied and pending SQL migrations |
| `python scripts/migrate.py` | Apply the pending SQL migrations |
| `python scripts/verify_db.py` | Check grants, policies and views (`--write-checks` adds the write tests) |
| `python scripts/import_geo_data.py` | Reload the zoning blocks and reassign every listing's block |
| `python scripts/export_user_state.py` | Save favorites and notes to `backups/` |
| `python -m portal_inmobiliario.exchange_rates` | Refresh the UF and dollar values only |

Do not apply migrations while a pipeline run is in progress.

The pipeline is run by hand, from a home connection: Portal Inmobiliario answers GitHub's
servers with a verification page instead of listings, so the scheduled GitHub Actions run is
paused. `.github/workflows/daily-sync.yml` says how to resume it on a self-hosted runner.

## More

- `sql/README.md`: how migrations work and how to roll one back.
- `docs/web-app-design.md`: the reviewed design and milestones of the web app.

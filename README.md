# portal-inmobiliario

Homes for rent and for sale from Portal Inmobiliario (north-east Santiago), scraped into
Supabase, plus a private web app to explore them on a map.

## Layout

```
├── src/portal_inmobiliario/   Python code that is imported
│   ├── scraper.py             search the portal, one kind of listing at a time, and clean it
│   ├── portal_client.py       requests to the portal: browser fingerprint, proxy, retries
│   ├── kinds.py               the four kinds of listing: rent or sale, apartment or house
│   ├── database.py            tables, connection, sync and price history
│   ├── listing_details.py     each listing's own page: pictures, specifications, date, fees
│   ├── exchange_rates.py      daily UF and dollar values
│   ├── locations.py           zoning block of each listing
│   ├── clock.py               the time in Chile, which is the one stored
│   ├── awake.py               keeps the PC from going to sleep during a long command
│   └── paths.py               folders of this repository used by the code
├── scripts/                   Python commands that are run
│   ├── fetch_data.py          the daily run: searches, sync, rates, zoning blocks, pages
│   ├── import_geo_data.py     load the zoning blocks in data/geo/
│   ├── migrate.py             apply the SQL migrations
│   ├── verify_db.py           check what the browser roles can reach
│   └── export_user_state.py   back up favorites and notes
├── tests/                     unit tests of the Python code (no database, no network)
├── sql/migrations/            views, grants and policies for the web app (see sql/README.md)
├── data/geo/                  zoning blocks, one GeoJSON file per commune
├── docs/                      design of the web app
├── web/                       the React app (Vite, TypeScript, Tailwind, shadcn/ui)
│   ├── src/                   application code; unit tests sit next to it as *.test.ts
│   ├── tests/e2e/             browser tests (Playwright)
│   └── scripts/               build checks
└── .github/workflows/         checks for web/ on every push; the daily pipeline job
```

## Setup

### Pipeline

Python 3.13.

```
pip install -r requirements.txt
```

This installs the pinned dependencies and the project itself in editable mode, so
`import portal_inmobiliario` works from scripts and notebooks and code changes need no reinstall.

Then create a `.env` file in the repository root (it is ignored by git) with one value:
`DATABASE_URL` (the Supabase session pooler connection string). In GitHub Actions the same name
is a repository secret; `SUPABASE_URL` and `SUPABASE_SECRET_KEY`, which the pipeline used while
it stored pictures, stay among the secrets until milestone 13.6.

A second one, `PORTAL_PROXY_URL` (`http://user:password@host:port`), is the proxy of the
requests to the portal. GitHub Actions needs it as a repository secret, and takes it in every
run. On a PC the requests go out directly and the value is not needed: it is used only when the
command is started with `PORTAL_USE_PROXY=1`.

### Web app

Node.js 26 (`winget install OpenJS.NodeJS.LTS`).

```
cd web
npm ci
npx playwright install --only-shell chromium
```

The last command downloads the headless browser that the browser tests use (once per
machine). Then copy `web/.env.example` to `web/.env.local` and fill in the Supabase project URL
and the publishable key.

## Commands

### Pipeline

Run them from any folder; paths are resolved from the repository.

| Command | What it does |
|---|---|
| `python scripts/fetch_data.py` | Full daily run: for each kind of listing that is loaded its search and its sync, then the exchange rates, the zoning blocks and the pages of the new listings. `--kinds` names the kinds (the first search of a kind is what loads it), `--max-pages N` sets how many pages it may ask for (100; 0: none), `--dry-run` searches, says what would change and writes nothing |
| `python scripts/migrate.py --status` | List applied and pending SQL migrations |
| `python scripts/migrate.py` | Apply the pending SQL migrations |
| `python scripts/verify_db.py` | Check grants, policies and views (`--write-checks` adds the write tests) |
| `python scripts/import_geo_data.py` | Reload the zoning blocks and reassign every listing's block |
| `python scripts/export_user_state.py` | Save favorites and notes to `backups/` |
| `python -m portal_inmobiliario.exchange_rates` | Refresh the UF and dollar values only |
| `python -m portal_inmobiliario.listing_details --max-pages N` | Read the pages of up to N listings that wait for it: pictures, specifications, date and fees. `--backlog` adds the listings of a first load, `--without-fee` reads again the rents without a fee, `--kinds` names the kinds, `--pause S` sets the seconds between two pages |
| `python -m unittest discover -s tests` | Unit tests of the Python code (from the repository's root) |

Do not apply migrations while a pipeline run is in progress; a reading of pages is one too.

The full run is also scheduled once a day in GitHub Actions
(`.github/workflows/daily-sync.yml`), with a second hour as a net: a scheduled run leaves out
the kinds that were searched in the eight hours before it. Portal Inmobiliario answers GitHub's servers with a
verification page instead of listings, so there the requests to the portal go through the
proxy in `PORTAL_PROXY_URL`, and every URL gets several attempts
(`src/portal_inmobiliario/portal_client.py`). Some home or office connections get that page
too: then no page can be read from them.

### Web app

Run them inside `web/`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:5173 |
| `npm run dev:mock` | The same, with synthetic data and no Supabase (sign in with `demo@example.com` / `demo`) |
| `npm run verify` | Everything CI checks: lint and format, types, unit tests, build, secret scan of the bundle |
| `npm run check:fix` | Apply formatting and safe lint fixes |
| `npm run e2e` | Browser tests against a build with synthetic data (http://localhost:4173) |
| `npm run preview` | Serve the last build locally |

Only one `dev` or `preview` server per mode can run at a time; Vite refuses to start a second.

## More

- `sql/README.md`: how migrations work and how to roll one back.
- `docs/web-app-design.md`: the reviewed design and milestones of the web app.
- `docs/listing-kinds-design.md`: the design of milestones 13.1 to 13.6 (sales, houses, and
  pictures loaded from the portal).

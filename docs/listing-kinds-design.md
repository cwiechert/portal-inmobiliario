# Rent and sale, apartments and houses, pictures from the portal

> **Changed on 2026-12-15 (amendment 26 of `docs/web-app-design.md`, which wins).** A sale is
> shown, filtered and ordered in UF, with the pesos in small type. Decision 3 (section 8), and
> what sections 0, 5.3 and 5.4 say of a sale in pesos, is how it was first delivered.

The design for milestones 13.1 to 13.6 (between 13 and 14 of `docs/web-app-design.md`, where it
is amendment 22). Approved by the owner on 2026-12-07; every push and every change of the
database is still asked for at its step (section 3). Migrations 010 to 013. Checked against
the code at `cd623fa`
(milestones 12 and 13; pushed to `main` on 2026-12-07 at the owner's word, with the commit of
the job's new hour: `main` = `8c2cfae`). The owner's answers of
2026-12-07 are worked in (section 8): prices in pesos in both modes, the name `Properties`, the
stored covers go, the proxy stays the job's. So are the findings of an independent check of
this text against the code (it found no step after which the job or the app would be wrong;
two findings mattered, on `verify_db.py` and on the search's totals) and the measurements of
the search made that day (section 0), which changed how an area is read (2.3). A second check,
of those corrections alone, found 41 more points, each confirmed against the code or a
measurement and worked in: none stops a migration, and the ones that change what is built are
in 2.2, 2.3, 2.6, 3 and 5.1. A third check, of that round alone, held 34 of the 41 as fixed
and 7 as partly fixed, and found 15 points in the new text, each confirmed and worked in:
none stops a step, and the ones that change what is built are in 2.8 (the pages' constant),
2.12 (the number of a migration, what the second schedule searches again), 5.1 (who reads
what is open, what a failed load shows), 5.6 (a test hook) and 5.7 (228 px, the new cases).
A fourth check, of that round alone, held all 15 as fixed and found 8 small points in its
text, each confirmed and worked in: six of wording or of a figure, and two rules of 5.1
that a builder would have had to guess (when a mode counts as loaded, where the focus goes
when a load fails). A fifth check tried to break those two rules and nothing else. It held
the six facts and, of the first rule, its signal at each of the six moments named; it found
that a mode reached again was without its kept listings for one request, and five points
in the second rule. Both rules were made simpler: the kept listings are asked for by one
query per mode, and a failed load keeps the heading, so nothing that can have the focus
goes (5.1, 5.7); and a change of mode no longer ends a zone being drawn (5.2). That round
changes bundle C (13.5) alone. It was read against the code by the assistant and by no
further independent check: step 12 asks for one before C is written.

The build of 13.1 and the reviews of its code (2026-12-07 and 2026-12-13) changed this text
where they found it short or wrong, each change confirmed against the code or a measurement:
the second proof of 010 also asks for the row of each stored kind (1.3); what 012's proof has
to compare besides (1.5); what `verify_db.py` counts, and on which snapshot (1.6); a proxy of
the system is never taken (2.2); how a gallery is read, and which page is a listing's (2.4);
the cap of a page's specifications, 100 where it was 60, and what becomes of a block (2.6); how
steps 1 to 3 are run (section 3); the size of a row of `property_pages` (6.3); and the clock:
every stored time is taken in Chile's zone by `clock.py`, wherever the computer is, in place of
the check of 2.7 that stopped a PC set to another zone (2026-12-13, when the owner's PC was four
hours ahead of Chile and the batch of step 3 would have stored those hours).

Building 13.2 (2026-12-13) and the independent check of its code changed one rule and some
details. The rule: a sync ends listings when its search gave nine in ten of the listed ones
**that one of the kind's last two syncs saw**, not of all the listed ones (2.5). The listings
that a short search leaves are listed too, so with the first rule a few short days in a row put
the share out of reach for good: replayed on the runs of 2026-12-07 to 12-12, two were enough.
The details: a search page that contradicts its own total is asked for again, the halves of a
split area are judged against what it declared whole, and an empty furnished search fails its
kind (2.3); the stop on requests is checked before each address (2.3, 2.8); a scheduled run
leaves out the searched kinds also when its command names them, and one started again from the
Actions page does not (2.7, 2.12); an error of the zoning blocks, the pages or the check of the
rates is logged, the next step goes on, and the last lines of the log name all that failed
(2.7); a dry run creates no table, names at most 50 of the listings that changed, and counts
them all by the columns that differ (2.7); the line per kind also says how many versions were
recorded (2.9); and `test_fetch_data.py` holds what the command does when a kind fails (2.11).
The first real run (step 4, the same day) changed one more: the daily run reads the last pages
of a first load too (2.6).

Building 13.3 (2026-12-13 and 14) and the independent check of bundle B changed these details,
all in 5.3 unless another place is named. A house has `Built area` and `Land` in the place of
the two areas of an apartment. The tags are also in the title cell of the table. The label
under a project's marker has its `from` too. A fee that a page states and the price does not
count stays among the specifications, and the panel says "No common expenses added": of the
354 houses read, 222 state a fee that does not count (203 of them zero), and the panel said they
state none (risk 12 has the figures). The owner being abroad, the first loads run from a
relative's Mac in Chile (section 4).

Milestone 13.5 (bundle C) was brought forward at the owner's word on 2026-12-14, before the
apartments for sale are loaded and while the pages of the houses are still being read: "let it
look empty when there is nothing, but ready for when the data arrive". So sale mode shows the
houses, and a mode (or a type) without listings is an answer of the app and not an error. What
building it changed here: an empty mode says `There are no listings for sale yet.`, with no
`Clear filters` (5.1); the slider steps are set, and no price limit judges a sale until the
apartments are there (5.4, step 11); there is no `domain/mode.ts`, each rule sits where its
rent already was (5.4); the sale's specifications keep "Gastos comunes", which no price holds
(5.3); the filter of the new listings stays through a change of mode, and a load that the user
leaves ends on its own (5.1, 5.2); the export asks for what it writes (5.5). The app was tried
against the 4,752 real rows, and against 15,502 made from them (5.7).

## 0. What is fixed, the words, the measurements

Fixed by the owner: four kinds (rent and sale × apartment and house) with the rectangle and the
filters of today; rent and sale are two modes of the app, never mixed; apartment or house is a
filter inside a mode; a sale's price is the listing's price, with no building fees added; no
picture is stored any more, the ids of a listing's gallery are kept as text and the browser
loads the pictures from the portal's picture server; the paid proxy is for the GitHub job only,
and the first load runs from the owner's PC; a price is shown in pesos in both modes, as today,
with the published UF in the small type; the app is named `Properties`; the stored covers are
deleted (done on 2026-12-13, section 8).

The assistant writes code and runs read-only checks. The owner approves every push and every
database change and runs `scripts/migrate.py`. A command of the load is started by the owner in
a terminal, or by the assistant after the owner's yes for that step. A yes covers the commands
named in the step and nothing after them.

Words used below:

- **Kind**: an operation and a type. Slugs: `rent-apartment`, `rent-house`, `sale-house`,
  `sale-apartment` (this is also the order of a run).
- **Search page**: one answer of the search API (100 results). **Page**: a listing's own page
  (phone version), which has its gallery, publication date, building fees and specifications.
- **Bundle**: what Vercel serves. "Pre-A" is today's (with milestones 12 and 13), then A (13.1),
  B (13.3), C (13.5).
- **Job**: the scheduled GitHub workflow "Daily sync" (code of `main`, through the proxy,
  120 minutes at most). Scheduled runs start 15 to 17 hours late (section 2.12).

Measured on 2026-12-07 (probes in the scratchpad; every figure below comes from here). The
counts of the database are of that morning, before the day's sync at 10:42, which left 2,411
rows, 1,999 of them listed: they move every day, and each step reads its own.

| What | Figure |
|---|---|
| Results with the daily filters | rent/apartment 2,012; rent/house 350; sale/house 4,817; sale/apartment 10,685. Total 17,864, new 15,852, sales 15,502. Read at 01:15; at 10:00 the sale apartments were 10,892, 2% more, so every sum below that stands on 10,685 is that much low (15,709 sale pages would be 10.2 hours and 2.95 GB) |
| Search page | 100 results, 32 KB gzip. The existing headers work for all four searches |
| The first page of a search (no start, or `_Desde_0`) | Not always the first hundred of the pages that have a start. At 10:00 it wrapped some results in groups (`GROUP_ITEMS_INTERVENTION`: 3 and 8 on the whole rectangle for rent and sale apartments), declared a lower total (1,907 against 2,009) and left results out: of the results 2 to 101, today's paging (the first page, then `_Desde_101`) missed 5 rent apartments (2 inside wrapped results, 3 on no page: the job had ended those three the day before) and 8 sale apartments (all inside wrapped results). At 11:35 the same rent search had no wrapped result, one total on the three pages asked (1,997) and nothing missed. `_Desde_1` is not a page of the API: three attempts of three failed, for rent and for sale apartments, and the last of each was answered with the search's web page (HTML, 1.4 and 1.5 MB). From `_Desde_2` on, a page is 100 plain cards with no wrapped result, and any start is taken (`_Desde_93`, `_Desde_98`). A wrapped card is not its listing's plain card: of eight compared with their plain card, all differ in title, headline, location text and address of the page, and four in the price |
| The first result of a search (the one no page with a start gives) | A plain card of the first page in four readings: exactly one plain card of that page was on no other page read (the furnished rent search at 11:31 and 11:35 and the rent search at 11:35; at 11:35 it was the page's first card, and the reading of 11:31 did not save which card it was; the sale-apartment search at 10:04). In the rent search it came inside a wrapped result, as far as two readings two minutes apart can tell: at 10:04 no plain card of the first page was missing from the other pages read, and at 10:06 one of that page's three wrapped cards was not a plain card of `_Desde_2` |
| The furnished search of rent apartments (697 declared) | Its first page declared 671 and 670, had no wrapped result, and left out 5 of the results 2 to 101, at 11:31 and at 11:35. All five are stored as furnished and were seen by the day's sync at 10:42, and no stored version differs from the one before it in `furnished` (0 of 91): what a first page leaves out changes with the moment it is asked |
| The total a page declares | Not a steady figure. Rent apartments: 1,907 on the first page and 2,009 on `_Desde_101` in one run at 10:00; `_Desde_2` said 1,913 in one run and 2,009 in the next; `_Desde_0` said 2,008; the three pages asked said 1,997 at 11:35. Sale apartments: `_Desde_2` said 10,670 in one run and 10,892 in the next, as every other page of that hour did; 10,685 nine hours before (1,913 and 10,670 were printed by the probe's first run, which was not saved to a file) |
| One whole search of rent apartments read from `_Desde_2` (26 requests, 2 areas, 2026-12-07) | 2,003 distinct listings against 2,009 declared (the largest total of each area, summed): 0.3% under. Today's paging would have missed 1 of them. 6 listings the job ended on 2026-12-06 were on the portal: 0.3%, the level of a search's misses, which come back on the next run |
| Cards of projects (a range in their texts: "1 a 2 baños", "23 - 56 m² útiles") | 3 of 99, 0 of 350, 6 of 99, 69 of 92 on first pages; 0 of 100 on second pages |
| Ids shared between two searches | none in 640 cards; all 640 inside the rectangle, all with a cover id |
| A page | 124 to 222 KB gzip (188 KB used for sums, above the 157 KB the three weighed pages average); 2.34 s a page direct from the PC (2,001 pages in 78 minutes, 2,000 answers in 2,031 attempts) |
| The job on GitHub, through the proxy (its three runs there since the proxy, all started by hand: 2026-12-05, 06 and 07; one kind) | The workflow's own steps (checkout, Python, `pip install`): 27 to 40 s, a run's duration on the Actions page less the time from the script's start to its last stored picture. From the script's start to the first page (about 30 search pages, the sync, the rates, the zoning blocks): 90, 85 and 228 s; on the last no rate of either currency was stored (102 s if the source answers none of three attempts of 15 s for each), and only the log tells the rest apart. A page with its cover's download and upload: 2.46, 2.65 and 2.82 s (6, 25 and 65 listings; no gap over 10 s) |
| Galleries | 9 to 41 pictures (the 9 on a project's page, read by the build of 13.1); no publication date on four pages of projects |
| Specifications a page states | 44 and 45 names on the two rent apartments counted by the build of 13.1, 4 on a project's page; the longest name 29 characters, the longest text 19. Every pair the pattern of 2.6 found on those pages is a specification. No page of a house or of a sale was counted |
| Picture server (`http2.mlstatic.com`) | `D_NQ_NP_<id>-V.webp` 320 px wide, 3.5 to 26 KB; `D_NQ_NP_2X_<id>-O.webp` up to 1000 px wide, 50 to 154 KB; covers of 12 ended listings still answer. In a browser, from a page of another site and without a referrer, six pictures of six loaded (status 200, `access-control-allow-origin: *`, no `cross-origin-resource-policy`). A picture that does not exist is redirected (302) to the portal's own "not available" drawing, a square GIF of the size asked for (320 px, 4,922 B; 1000 px, 18,538 B) |
| New rent apartments a day | 25 to 78. Turnover of sales: not known |
| Database | 31 MB; a listing about 980 B, a history version about 540 B, a row of the view about 1,030 B of JSON |
| `listings_v` as owner | first request 119 ms, a later page 48 ms, at 2,415 history rows |

## 1. Data model and migrations

### 1.1 What changes

| Object | Change | Existing rows |
|---|---|---|
| `property_data.operation`, `.property_type` | new, `not null`, checked. A default (`'rent'`, `'apartment'`) from 010 until 011 | the 2,346 rows take the defaults (a change of metadata, no rewrite) |
| `property_data.cover_id` | new: the id of the cover on the picture server, from the search card | filled from `property_pictures.source_id` where `position = 0` (2,331 rows) |
| `listing_kinds` | new table, at most four rows: the kinds that are loaded and the day each was first searched | 010 inserts `rent/apartment` with `min(inserted_at)::date` |
| `property_pages` | new table, one row per listing whose page was asked for: gallery ids, specifications, when, and how it went | empty until the batch of 13.1 |
| `listings_v` | the text of 008 plus `where p.operation = 'rent' and p.property_type = 'apartment'`: what every bundle before A reads, so none of them can show a house or a sale. Dropped in 012 | same rows and columns, proved inside 010 |
| `all_listings_v` | new view, 44 columns: the 40 of `listings_v` without `cover_path`, plus `operation`, `property_type`, `is_project`, `cover_id`, `page_read_at` | read by bundles A, B and C |
| `property_pictures`, the bucket, the storage policy of 005 | not written from 13.2; removed in 13.6 (012, 013) | the files were deleted on 2026-12-13 (decision 5); the rows, the empty bucket and the policy stay until 13.6 |
| `property_history`, `search_runs`, `current_rates_v`, `price_history_v`, `user_listing_state`, `exchange_rates`, `geo_locations` | unchanged | |

No index is added. `property_history` is read through its primary key `(property_id, version)`
and `property_pages` through its own. A partial index on `property_data (operation, id) where
delisted_at is null` is the named remedy if the timing check of section 7 (risk 6) asks for it.

### 1.2 The content hash and the history

| Column | In the hash | In `property_history` | Why |
|---|---|---|---|
| `operation`, `property_type` | no | no | They say which search a listing came from, not what it says. In the hash they would change the hash of every listing a run sees (2,012 that morning) and write as many versions for nothing |
| `cover_id` | no | no | It changes by itself (2 of 99 in three days) and is not in today's hash. It is updated on every sync without a version |
| `furnished` | yes, as today | yes | `NULL` for a sale (there is no furnished search for sales): the hash text holds the constant `None` |
| everything in `property_pages` | no | no | Facts of the page, dated by `checked_at` |
| `common_expenses_clp`, `published_date_approx`, `location_id` | no, as today | no | |

`CONTENT_COLUMNS` (`scraper.py:70-73`) and the hash function do not change. In `database.py`
the three new columns join the exclusion tuple of `DATA_COLUMNS` (`:55-58`), from which
`property_history` and the upsert are built: without that line the history table would be
declared with columns it does not have.

### 1.3 Migration 010 `010_kinds_and_pages.sql` (step 1)

`scripts/migrate.py` runs `create_missing_tables` first (`migrate.py:67`), from the working
tree, so the two tables below exist when the file runs. They are declared in `database.py`
(the rule: a table Python writes is defined only there); the event trigger `ensure_rls` and the
default privileges of 001 leave a new table closed to the browser roles from its first moment.

What `create_missing_tables` issues:

```sql
create table listing_kinds (
  operation     text not null,
  property_type text not null,
  first_day     date not null,          -- the date of the kind's first sync
  primary key (operation, property_type)
);

create table property_pages (
  property_id   text primary key references property_data (id) on delete cascade,
  checked_at    timestamp not null,     -- Chile time: when the page was last read; for a
                                        -- page never read, when it was last asked for
  status        text not null constraint property_pages_status_check
                  check (status in ('read', 'gone', 'failed')),
  attempts      integer not null default 0,   -- runs in a row that ended 'gone' or 'failed'
  picture_ids   text[] not null default '{}', -- the gallery in page order; never emptied again
  cover_at_read text,                   -- property_data.cover_id when the page was read
  specs         jsonb                   -- [["Superficie total", "425 m²"], ...] in page order
);
```

The file:

```sql
-- 1. The kind and the cover. The two defaults are for the pipeline code that does not name the
--    kind yet; 011 drops them. Checks inline, so the statement is skipped whole on a database
--    where create_missing_tables made the columns.
alter table public.property_data
  add column if not exists operation text not null default 'rent'
    check (operation in ('rent', 'sale')),
  add column if not exists property_type text not null default 'apartment'
    check (property_type in ('apartment', 'house')),
  add column if not exists cover_id text;

update public.property_data p
   set cover_id = pic.source_id
  from public.property_pictures pic
 where pic.property_id = p.id and pic.position = 0 and p.cover_id is null;

-- 2. The first day of the kind that exists. Without this row every stored listing would lose
--    its "first seen" date in all_listings_v.
insert into public.listing_kinds (operation, property_type, first_day)
select 'rent', 'apartment', min(inserted_at)::date
  from public.property_data
having min(inserted_at) is not null
on conflict do nothing;

-- 3. The two tables: signed-in users read, nobody else (the pattern of 007). No FORCE.
alter table public.listing_kinds  enable row level security;
alter table public.property_pages enable row level security;
revoke all on table public.listing_kinds, public.property_pages from public, anon, authenticated;
grant select on table public.listing_kinds, public.property_pages to authenticated;
-- for each of the two tables:
create policy "authenticated read" on public.<table> for select to authenticated using (true);
create policy "no anonymous sessions" on public.<table> as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

-- 4. listings_v, for the bundles deployed before this milestone: rent apartments only.
create view public.listings_v_next with (security_invoker = true) as
  -- the statement of 008 from "with h as (" to ") t", unchanged, and then:
  where p.operation = 'rent' and p.property_type = 'apartment';

do $$ begin
  if exists (select * from public.listings_v      except all select * from public.listings_v_next)
  or exists (select * from public.listings_v_next except all select * from public.listings_v)
  then raise exception 'listings_v would change'; end if;
end $$;

drop view public.listings_v;
alter view public.listings_v_next rename to listings_v;
revoke all on table public.listings_v from public, anon, authenticated;
grant select on table public.listings_v to authenticated;

-- 5. all_listings_v: every kind. History per listing, so a request costs the history of the
--    rows it returns and not of the whole table (in 008 the window over all of
--    property_history is computed for every request, the count of the first one included).
create view public.all_listings_v with (security_invoker = true) as
select
  p.id, p.operation, p.property_type, p.title, p.url, p.lat, p.lon,
  p.price, p.currency,
  round(n.price_clp) as price_clp,
  case when p.currency = 'CLF' then round(p.price::numeric, 2)
       else round(n.price_clp / r.uf_clp, 2) end as price_uf,
  p.bedrooms, p.bathrooms, p.useful_area_m2, p.total_area_m2,
  n.area_m2,
  round(n.price_clp / n.area_m2) as price_clp_per_m2,
  round(n.price_clp / r.uf_clp / n.area_m2, 3) as price_uf_per_m2,
  p.furnished,
  -- A card that gives ranges ("1 a 2 baños", "23 - 56 m² útiles") is a project's, and its
  -- price the lowest of its units. A project whose card gives single figures is not told
  -- apart here (section 5.3).
  exists (select 1 from unnest(p.attributes) a(t)
          where t like '% a %' or t like '% - %') as is_project,
  p.inserted_at as first_seen_at, p.updated_at, p.last_seen_at, p.delisted_at,
  (p.delisted_at is null) as is_active,
  p.published_date_approx,
  n.listed_date, n.listed_date_source,
  (n.end_date - n.listed_date)       as days_on_market,
  (n.end_date - p.inserted_at::date) as min_days_on_market,
  coalesce(p.cover_id, pic.source_id) as cover_id,     -- the join goes in 012
  case when pg.status = 'read' then pg.checked_at end as page_read_at,
  hs.price_changed_at, hs.prev_price, hs.prev_currency,
  round(n.prev_price_clp) as prev_price_clp,
  case when n.prev_price_clp > 0
       then round((n.price_clp - n.prev_price_clp) / n.prev_price_clp * 100, 1) end
    as price_change_pct,
  round(n.max_price_clp) as max_price_clp,
  case when n.max_price_clp > 0
       then round((n.price_clp - n.max_price_clp) / n.max_price_clp * 100, 1) end
    as drop_from_peak_pct,
  hs.price_change_count, hs.version_count,
  f.common_expenses_clp,
  round(t.total_clp) as total_clp,
  round(t.total_clp / n.area_m2) as total_clp_per_m2
from public.property_data p
cross join public.current_rates_v r
left join public.listing_kinds k
       on k.operation = p.operation and k.property_type = p.property_type
left join public.property_pages pg on pg.property_id = p.id
left join public.property_pictures pic on pic.property_id = p.id and pic.position = 0
cross join lateral (
  select count(*)::int                                   as version_count,
         (count(*) filter (where w.changed))::int        as price_change_count,
         max(w.price_clp_now)                            as max_price_clp,
         max(w.version) filter (where w.changed)         as price_changed_at,
         (array_agg(w.prev_price    order by w.version desc) filter (where w.changed))[1]
           as prev_price,
         (array_agg(w.prev_currency order by w.version desc) filter (where w.changed))[1]
           as prev_currency
  from (
    select hh.version,
           lag(hh.price)    over v as prev_price,
           lag(hh.currency) over v as prev_currency,
           (row_number() over v > 1
            and (hh.price is distinct from lag(hh.price) over v
                 or hh.currency is distinct from lag(hh.currency) over v)) as changed,
           (case hh.currency
              when 'CLP' then hh.price
              when 'CLF' then hh.price * r.uf_clp
              when 'USD' then hh.price * r.usd_clp end)::numeric as price_clp_now
    from public.property_history hh
    where hh.property_id = p.id
    window v as (order by hh.version)
  ) w
) hs
cross join lateral (
  select
    (case p.currency
       when 'CLP' then p.price
       when 'CLF' then p.price * r.uf_clp
       when 'USD' then p.price * r.usd_clp end)::numeric as price_clp,
    (case hs.prev_currency
       when 'CLP' then hs.prev_price
       when 'CLF' then hs.prev_price * r.uf_clp
       when 'USD' then hs.prev_price * r.usd_clp end)::numeric as prev_price_clp,
    -- A house's total area is its land: its price per m2 is on the built area or not at all.
    (case when p.property_type = 'house' then nullif(p.useful_area_m2, 0)
          else coalesce(nullif(p.useful_area_m2, 0), nullif(p.total_area_m2, 0)) end)::numeric
      as area_m2,
    coalesce(p.delisted_at::date, r.today_cl) as end_date,
    -- A listing first seen on the first day of its kind has no known listing date.
    case when p.published_date_approx is not null then p.published_date_approx
         when p.inserted_at::date > k.first_day then p.inserted_at::date end as listed_date,
    case when p.published_date_approx is not null then 'published'
         when p.inserted_at::date > k.first_day then 'first_seen'
         else 'unknown' end as listed_date_source
) m
cross join lateral (
  select m.price_clp, m.prev_price_clp, m.area_m2, m.end_date, m.listed_date, m.listed_date_source,
         greatest(hs.max_price_clp, m.price_clp) as max_price_clp
) n
cross join lateral (
  -- The fee band of 008, for a rent only: a sale's total is its price.
  select case when p.operation = 'rent'
               and p.common_expenses_clp
                   between 0.02 * round(n.price_clp) and 0.50 * round(n.price_clp)
              then p.common_expenses_clp end as common_expenses_clp
) f
cross join lateral (
  select n.price_clp + coalesce(f.common_expenses_clp, 0) as total_clp
) t;

-- 6. Proof: for the rows that exist, the 39 columns the two views share are equal (the 40 of
--    listings_v without cover_path), and a cover is missing in one exactly where it is missing
--    in the other. Any difference raises, and the file is rolled back. So does a stored listing
--    whose kind has no row in listing_kinds: no stored listing is dated by its first day yet,
--    so the comparison alone would pass without the row of step 2.
do $$
declare
  shared text;
  differs boolean;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into shared
    from information_schema.columns
   where table_schema = 'public' and table_name = 'listings_v' and column_name <> 'cover_path';
  execute format(
    'select exists (select %1$s from public.listings_v except all
                    select %1$s from public.all_listings_v)
         or exists (select %1$s from public.all_listings_v except all
                    select %1$s from public.listings_v)', shared) into differs;
  if differs then raise exception 'all_listings_v differs from listings_v'; end if;
  if (select count(*) from public.listings_v) <> (select count(*) from public.all_listings_v)
     or exists (select 1 from public.listings_v l join public.all_listings_v a using (id)
                 where (l.cover_path is null) <> (a.cover_id is null))
  then raise exception 'a row or a cover is in one view only'; end if;
  if exists (select 1 from public.property_data p
              where not exists (select 1 from public.listing_kinds k
                                 where k.operation = p.operation
                                   and k.property_type = p.property_type))
  then raise exception 'a stored listing has no row in listing_kinds'; end if;
end $$;

revoke all on table public.all_listings_v from public, anon, authenticated;
grant select on table public.all_listings_v to authenticated;
notify pgrst, 'reload schema';
```

Checked ahead on 2026-12-07, read-only: the statement of `all_listings_v` above, run as a
plain query with stand-ins for what 010 adds (the two kind columns and `cover_id`, the one row
of `listing_kinds`, an empty `property_pages`), gives the 44 columns. Its 39 shared columns
equal `listings_v` for all 2,346 rows (`except all` both ways), a cover is missing in one
exactly where it is missing in the other, 4 rows are projects, and the first 1,000 listed rows
take 41 ms where the view of 008 takes 66 ms.

The file itself was read the same way once it was written (2,411 rows that afternoon): the
server's parser takes each of its 22 statements, the statement of `listings_v_next` is 008's
character for character with the one line added, and both proofs end without raising. Each
raises on a wrong variant: a row left out, every row stored as a sale, a first day before
every listing, a cover on every row, no row in `listing_kinds`, a row of another kind. The
last condition of the second proof is there for those two: no stored listing is dated by its
first day yet (2,390 have a published date, 21 none), so the comparison alone passes without
the row of step 2, and the reader of 2.6 would then find no kind to read.

How long the file holds the tables: it takes `property_data` exclusively at its first
statement and `listings_v` at the drop, about 0.4 s later, and its two proofs take about 1.2 s
on the server (their queries were timed; the rest follows from the lock rules and was not
reproduced, which would take the DDL). A request of the app for `listings_v` that arrives in
that 0.4 s holds the view and waits for the table, and `migrate.py` then gives up at its lock
timeout of 500 ms (`migrate.py:27`), below the server's deadlock timeout of 1 s. Nothing of
the file is applied and the request is answered by the old view; the same command is run
again. Step 1 is run with the app closed for that reason.

"Rolled back" covers the file only. `migrate.py` makes the two tables before the file and
outside its transaction (`migrate.py:67`), so after a failed 010 they stay: empty and closed
(row level security on by the event trigger, nothing granted) until the file is applied.

The rollback block of the file (usable until step 5, see section 3): drop `all_listings_v`;
`listings_v` again as 008 wrote it, with its grants; drop the policies and the grants of the two
tables; `alter table property_data drop column operation, drop column property_type, drop column
cover_id`; take the two tables out of `database.py`, then `drop table property_pages,
listing_kinds`; delete the row of `schema_migrations`.

Every later migration that writes one of the two views again carries the same kind of proof
(new view under another name, `except all` both ways against the one in use, then drop and
rename).

### 1.4 Migration 011 `011_kinds_required.sql` (step 6)

Applied once the pipeline that names the kind has run green on `main`, and before the first row
of another kind exists.

```sql
alter table public.property_data
  alter column operation drop default,
  alter column property_type drop default;

-- Listings the old code inserted between 010 and the new pipeline have a stored cover
-- and no cover_id unless a later sync saw them.
update public.property_data p
   set cover_id = pic.source_id
  from public.property_pictures pic
 where pic.property_id = p.id and pic.position = 0 and p.cover_id is null;
```

Why: the upsert on `main` (`8c2cfae`) names 15 columns (`database.py:174-198`). Without the
defaults its
first row fails on `not null`, before PostgreSQL looks for the conflict; the transaction of
`fetch_data.py:36-38` is rolled back and the script ends with exit 1, before its delisting
(which is over the whole table, `database.py:212-223`) and before its details step (which would
visit every listed row without a stored picture, with no limit, `listing_details.py:88-99`).
So the workflow's script from before this milestone cannot write once another kind is stored,
whoever starts it (a revert, or "Run workflow" from an old branch). The old reader is not held
by this: `python -m portal_inmobiliario.listing_details` from a checkout of before push A
inserts no row of `property_data` (it stores covers and writes dates and fees), so it would
run, over every listed row of every kind (`listing_details.py:88-99, :209-213`); only the
rule of section 3 keeps it from being started. From push A that command is the reader of
2.6, which takes the loaded kinds and starts only with `--max-pages`.
`verify_db.py --write-checks` confirms the first in a transaction that is rolled back. It first
reads whether the two columns still have a default:
with them (before 011) an insert that names today's 15 columns must work, and without them it
must fail with SQLSTATE `23502`; it prints which of the two it found. So one script passes
before and after 011, and travels with the push of step 5. It is a check of its own (V9, under
`--write-checks`) and no part of V8, whose two early `SKIP` returns (`verify_db.py:344-357`)
would skip it. Rollback of 011 (only while no row
of another kind exists): `set default` on both.

### 1.5 Migrations 012 and 013 (13.6)

`012_stored_pictures_unread.sql`: `all_listings_v` again with `p.cover_id` and without the
join to `property_pictures` (new name; the proof is the `do` block of 010's step 4 with the
two names of this view, so on all 44 columns, and two comparisons more, because its statement
is new text where 010's was 008's own: `except all` goes by position and by value, so it does
not see a column renamed, one of another type with the same figures, or a numeric of another
scale, which is another text for the app. So 012's block also compares the columns of the two
views in the catalog, name and `format_type` by position, and the rows as
`to_json(row)::text`; drop, rename, grants); `drop view
public.listings_v`; `drop policy "authenticated can sign property pictures" on
storage.objects` (made by 005); revoke `authenticated`'s grant on `property_pictures` and drop
its two policies (made by 004). From 012 on a bundle from before A cannot load (a reload
brings the current one). Its rollback block is written out in the file, because three files
made what it removes: the view statements of 010, the grant and the two policies of
`property_pictures` from 004, and the storage policy of 005.

`013_drop_property_pictures.sql`: `drop table public.property_pictures;`. No rollback: its rows
are the only list of the stored files. It is applied after `database.py` on `main` no longer
declares the table (or the next run would make it again, empty), with the owner's yes; the
bucket is emptied and deleted in the dashboard after it. Pipeline code from before that push,
started after 013, makes the table again, empty (every run starts with
`create_missing_tables`, `fetch_data.py:31`). Code from before step 5 then fails at its insert
(1.4); the code of steps 5 to 14 runs on, green. Either way `verify_db.py` reports the table
and it is dropped again by hand.

### 1.6 `database.py`, `verify_db.py`, `sql/README.md`

- `database.py`: the three columns on `properties` (`nullable=False` and named checks
  `property_data_operation_check`, `property_data_property_type_check` for the first two, no
  Python default), the two tables above, the longer exclusion tuple.
- `verify_db.py` changes four times, each change committed with what it matches (section 3
  says which push carries it). Today three of its checks read `listings_v` (V5, V6 and V7),
  two of them count its rows against `property_data`, and two of its lists name
  `property_pictures`: left as they are, the script fails once a house is stored, and
  prints FAIL for V5, V6 and V7 once 012 drops the view (`run()` turns an error of a check
  into a FAIL line, `:399-406`).
  - **With 010.** `TABLES` and `READ_ONLY_TABLES` get `listing_kinds` and `property_pages`,
    and `VIEWS` gets `all_listings_v` (`:29-38`). V5 reads `all_listings_v` where it reads
    `listings_v` (`:204-233`): its rows are those of `property_data` (`:241`), the fee rule
    holds for rents and `total_clp = price_clp` for sales, `listings_v` has exactly the
    rent apartments, and every stored kind has its row in `listing_kinds` (the sync of 2.5
    writes it in the transaction of the kind's first listings, so this holds at every
    commit); its comment names `--without-fee`. V6, as a signed-in user
    (`:285-289`): the rows of
    `all_listings_v` are those of `property_data`, and the rows of `listings_v` are its rent
    apartments; both views are refused to `anon` (`:276`) and empty for an anonymous session
    (`:296`). New in V6: a signed-in user gets the owner's figures for `count(cover_id)`,
    `count(page_read_at)` and the rows whose `listed_date_source` is not `unknown`. The view
    is `security_invoker`, so a policy missing on `listing_kinds` or `property_pages` leaves
    the number of rows equal and those columns empty, which a count of rows does not see.
    The rows of the two tables themselves are counted the same way, because on the day of
    step 1 no listing has such a column filled by them (no page is read, no date is a first
    day), and an anonymous session must see none of their rows. `listing_kinds` has its row
    from step 1 on; `property_pages` has none until step 3, and a table without a row counts
    the same for everybody, so its policy is proved only from its first page on: step 3 runs
    the script between its 20 pages and the rest. The owner's readings and the
    signed-in user's are made in one transaction on one snapshot (`repeatable read`): in two
    transactions, 4.7 s apart as first written, every page a batch commits in between reads
    as a row that only one of the two sees, and the script is what the owner runs during a
    batch. V7
    asks REST for both views (`:324`). A timing as `authenticated` of the first request of
    each mode with its count (`statement_timeout '8s'`). It prints,
    per kind: listed, newest `last_seen_at`, pages read, gone, failed, waiting, left alone;
    and the newest `property_pages.checked_at`. Those two times are what "check for recent
    writes first" reads before a migration, instead of the clock.
  - **With the push of step 5.** The write-check of 1.4 (V9, under `--write-checks`).
  - **With 012.** `listings_v` leaves `VIEWS` and V5, V6 and V7 (V6 raises again any error
    that is not "permission denied", and a view that is gone gives another). `property_pictures`
    leaves `READ_ONLY_TABLES`, which V2 and V3 expect to have a grant and two policies; it is
    expected with row level security on and nothing granted, as `geo_locations` is. The
    storage check expects no policy.
  - **With 013.** `property_pictures` leaves `TABLES`.
- `sql/README.md`: the four rows of its table, and a note for a new database: once
  `database.py` no longer declares `property_pictures`, that table has to be made by hand
  (the `create table` statement is in the note) before `migrate.py` runs, because 003, 004,
  008, 010, 011 and 012 name it and an applied file is never edited; 013 then drops it.

## 2. Pipeline

### 2.1 `kinds.py` (new, 13.1)

```python
@dataclass(frozen=True)
class Kind:
    operation: str       # 'rent' | 'sale'
    property_type: str   # 'apartment' | 'house'
    # slug: 'rent-apartment'
    # api_url: 'https://www.portalinmobiliario.com/api/arriendo/departamento/'
    #          ('rent': 'arriendo', 'sale': 'venta', 'apartment': 'departamento', 'house': 'casa')
    # furnished_search: operation == 'rent'

KINDS = (Kind('rent', 'apartment'), Kind('rent', 'house'),
         Kind('sale', 'house'), Kind('sale', 'apartment'))    # the order of a run
def parse_kinds(words: list[str]) -> list[Kind]   # ['rent-house', 'sale-house'], or one word
                                              # with commas; an unknown word ends the command
                                              # before any request, naming the four
def loaded_kinds(conn) -> list[Kind]          # the rows of listing_kinds, in the order of KINDS
```

`--kinds` takes its kinds separated by spaces or by commas (argparse `nargs='+'`, each word
split at its commas), so a command means the same however a shell passes `a,b` (Windows
PowerShell 5.1 on the owner's PC passes it whole; checked). The commands here use spaces.
The kinds of a run are those named with `--kinds`, and without the argument the loaded ones.
So the job's command line never changes: a kind joins the daily search the morning after its
first search, and the first search of a kind is only ever started by naming it, by hand.

### 2.2 `portal_client.py` (13.1): the proxy is the job's

`PortalClient.__init__` takes `PORTAL_PROXY_URL` only when `GITHUB_ACTIONS == 'true'` (GitHub
sets it in every run) or `PORTAL_USE_PROXY == '1'`. Anywhere else the requests go out directly,
also with the address in `.env`, and the log line says so (the switch is read once `.env` is
loaded, so it is not written there). This replaces the rule "start a local command
with `PORTAL_PROXY_URL=`", which depends on the shell (in PowerShell an empty value removes the
variable and `.env` supplies the proxy again). One thing is added: a read-only
property `attempts`, the count the client already keeps and logs (`:59, :94`), which the two
stops on requests read (2.3, 2.6). And the session is opened with `trust_env=False`: curl
reads `HTTPS_PROXY` and `ALL_PROXY` by itself, so on a PC that has one of them the requests
would go through that proxy while the log says "directly". Nothing else changes in the file;
the address is still never logged.

### 2.3 `scraper.py`: the search (13.2)

- `search_kind(portal, kind, filters, lat_range, lon_range, log_totals=False) -> Found` replaces
  `fetch_listings`. `Found` holds: `cards` (the plain cards, one per id, with the boolean
  `furnished` for a rent and `None` for a sale), `wrapped_ids`, `declared`, `pages`.
- **How an area is read** (measured, section 0). First its first page as today, with no
  start: it gives a total and what the portal puts first, some of it wrapped. Then the pages
  from `_Desde_2` in steps of 100 (`_Desde_2`, `_Desde_102`, …), which hold plain cards only.
  A start is asked while it is not above the largest total seen so far, and after every full
  page: the rule of today's loop (`scraper.py:132-139`) with the starts moved by one, so an
  area of one result or none is its first page alone. So every result from the second on
  comes as a plain card. Today's paging (no start, then `_Desde_101`) never gets the ones the
  first page wraps or leaves out, and ends them if they were stored. It costs one search page
  more per area. The cards of the pages with a start are the content; a plain card of the
  first page is content only for an id no other page gave.
- **The first result of an area** is the one result no page with a start gives (`_Desde_1`
  is not a page of the API), so a run gets it from the first page or not at all. Measured
  (section 0): a plain card there in four readings, inside a wrapped result in one. Plain, it
  is content like any other. Wrapped, it is seen and not written (below), so a new one is
  inserted only once it is first no more. Left out, as the first page leaves out others, it
  is not seen, and a stored one is ended and comes back on a later run (in the furnished
  search: it is stored as unfurnished until the next run); that was not observed. So at most
  one listing per area is late or wrongly ended on a day: about 16 of 18,000, one for each
  area a run of four kinds reads (2 for the rent apartments, 1 for the rent houses, about 13
  for the sales). The log says, per area, what its first page gave that no other page did (below):
  one plain card on a normal day, a wrapped one or nothing on the others; more than one plain
  card means that first page still holds listings that left the search, which are seen once
  more and ended a run later. Risk 3 names what follows if those other days are many.
- `_get_page(portal, url, filters, start)`: the address is `kind.api_url`; `SEARCH_HEADERS`,
  the pause of 1 s and the 12 attempts stay. The run counts the requests it sent (every
  attempt: `portal.attempts`, 2.2) and raises before the next address once the count reaches
  `MAX_SEARCH_REQUESTS = 500`: the kind being searched fails and no later kind is searched in
  that run; what was synced before stays. (Checked after the address, as first written, an
  address that failed all its attempts passed the limit without the stop.)
- A page with a start is refused, and asked for again, when it holds fewer results than its own
  total leaves from that start on, by more than the allowance of a short search (5, or 3% of
  that total). It was never observed, but for the sales such a hole stays under the 3% of the
  whole search: about a hundred published listings would be ended without a word. The first
  page is not judged: it does leave results out.
- An area read to its end that comes short (the rule of "Complete or short" below) is read once
  more, and what both readings gave is taken together. Added on 2026-12-31: in the run of
  2026-12-30 an area of 1,261 sale apartments gave 1,188 although every page was full, right
  after a refused attempt at `_Desde_1002`. The likely reason is that the next connection got
  the results in another order, so some came twice and others not at all.
- `_search` keeps its rules (the largest total seen says how far to read, a full page is
  followed by the next, the metre-wide stop) with one limit moved: an area is split when its
  largest total passes `SPLIT_ABOVE = 1900`, or when its page at `_Desde_1802` comes full.
  So no page that touches the API's limit of 2,000 results is ever asked: with the starts
  moved by one the last would reach result 2,001, and what the API answers there was not
  measured. It also returns, per area read to its end, the largest total that area declared,
  and logs one line for it: its rectangle, that total, its distinct ids, and what its first
  page gave that no other page did (plain cards, wrapped ones). With `log_totals` it also
  logs the total of every search page.
- `_cards(data) -> (plain, wrapped_ids)`. A result with `polycard` is a plain card, as today. A
  result with `items` (`GROUP_ITEMS_INTERVENTION`) is wrapped: the ids of
  `item['items'][i]['polycard']['metadata']['id']` are kept as **proof of life only**. A wrapped
  card inserts nothing and updates nothing, because it is not its listing's plain card
  (section 0); its id counts as seen, so the first result of an area is not ended on a day it
  comes wrapped. Ids that came only wrapped and are not stored are counted in the log: at
  most one per area is expected.
- The furnished search (`FURNISHED_FILTER`) runs for rents only, is read the same way and is
  judged complete or short by the same rule, on its own totals; one that gives nothing is
  short. A listing is furnished when its id was seen there, plain or wrapped. Today's paging
  loses results of this search too (5 of its results 2 to 101, section 0), which today's code
  would store as unfurnished on a run that met such a first page (no stored version shows it so
  far). Short, it fails the kind before anything is written: a short one would turn furnished
  listings into unfurnished ones, and `furnished` is in the hash. For sales the portal's
  furnished filter does not hold (482 declared and 108 cards on the first page; 52 declared and
  60 cards), so there is none and `furnished` is `NULL`.
- Complete or short. `seen` = distinct ids, plain and wrapped. `declared` = the sum over the
  areas of the largest total each declared, and for an area that was split at least the total
  it declared whole: a half that wrongly answers 0 takes as much from the sum as from `seen`.
  For the same reason the search is short too when the halves of any split give fewer listings
  than their area declared, by the same allowance: an area of 300 sales would fit in the 3% of
  the whole search. The search is **short** when `seen < declared −
  max(5, 3% of declared)`. A total is not a steady figure (the first page of the rent
  apartments said 1,907 where the next said 2,009, 5% apart; section 0), which is why the rule
  takes each area's largest and can only say "about": the whole search of rent apartments
  read this way came 0.3% under it. A largest total one above what its area gave was
  measured once (402 declared, 401 results); more than that never. For sales no whole search
  was ever read: the dry run of step 9 shows `seen` against `declared` and every page's total before
  the first search (whether the largest or the middle total of an area is the steadier
  figure for sales is read there), and a search read to the end of every area that the rule
  still calls short means the rule is wrong, not the search (section 4).
- After cleaning: more than `max(5, 1%)` of the cards outside the rectangle raises (the portal
  is not applying the area).

### 2.4 `scraper.py`: cleaning (13.2)

`clean_listings(raw, kind)`:

- The hash is computed as today, over `df[CONTENT_COLUMNS]` (`:232-233`), before the new
  columns are added: `operation`, `property_type` and `cover_id`
  (`card['pictures']['pictures'][0]['id']` when it matches the id pattern, `None if pd.isna`).
- `furnished` for a sale is a column of `None` (dtype object).
- One rule changes, for cards of projects only: an attribute that starts with "estudio"
  ("Estudio a 2 dormitorios") gives 0 bedrooms, where today the 2 is taken. No stored listing
  has such a text on 2026-12-07 (the stored texts have nine shapes, none of them this one), so
  the rule changes no stored row today. One that arrived since gets one new version, and the
  dry run of step 4 shows it with `bedrooms` as its only difference.
- A house: its card gives "362 m² útiles" (`useful_area_m2`); "… totales" goes to
  `total_area_m2` as today. Nothing else is parsed for a house: its land is shown from the
  page's specifications, as stated (section 5.3).
- The gallery of a page, three changes that go with push A (13.1), before the first gallery is
  read: a page read without them would be stored as read and short, and a read page is not
  asked again. The id of a picture (`PICTURE_ID_PATTERN`) takes `ML[A-Z]` where it takes `MLC`
  (one cover of 640 is `MLA`); `Api.pictureUrl` of bundle A takes the same pattern. The
  gallery is read as the JSON it is and no longer up to its first `]`: each picture repeats the
  listing's title, and three of the listed titles of 2026-12-13 hold a bracket ("[id: W20862]"),
  which left one picture of their galleries. A gallery that is not JSON is refused, so the
  client tries again and a portal that changed its format stops the run. And a page is the
  listing's only when it holds the listing's id: until now a gallery was enough, and the search
  that a listing that ended leads to could give it the pictures of another one.

### 2.5 `database.py`: the sync (13.2)

`sync_properties(conn, listings, found, run_at, kind) -> SyncResult`, one transaction per kind
(the caller's). In this order:

1. Nothing scraped: raise (today a warning). An empty kind is a failed kind.
2. Ids of the scrape that are stored under another kind: more than `max(5, 1% of seen)` raises
   (the portal answered another search). Up to that many are taken out of the records and of
   the seen ids, and returned for `move_kinds` below.
3. A kind without a row in `listing_kinds` (its first search): refused when the search is short,
   and refused while `property_data.operation` still has a default (011 comes first).
4. `record_history(conn)`, unchanged.
5. The upsert of today. The records carry `operation`, `property_type` and `cover_id` for the
   insert; on a conflict only `DATA_COLUMNS` and `updated_at` are set, where the hash differs.
6. Reappeared: `delisted_at = null` for seen ids of this kind.
7. Seen: `last_seen_at = run_at` for every seen id of this kind, and for plain cards
   `cover_id = coalesce(<the card's>, cover_id)`.
8. Ended: `delisted_at = run_at` where `operation` and `property_type` are the kind's,
   `delisted_at is null` and the id was not seen. Skipped when the search is short, or when
   `seen < 0.9 ×` the listed rows of the kind that one of its last two syncs saw (those with
   one of the two newest `last_seen_at`, counted before the upsert; until 13.2 the limit is 0.5
   of the listed rows of the whole table). Skipped means: everything above is saved, nothing is
   ended, the run ends with exit 1. After a sync that ended its listings every listed row is of
   the last one. After one that did not, the one before it still counts, so two bad searches in
   a row do not make each other good. A search that is whole again after short ones ends what
   they left, and a real fall of more than 10% waits two runs, which end with exit 1.
9. `insert into listing_kinds (…, first_day = run_at::date) on conflict do nothing`.
10. `record_history(conn)`, unchanged.

Nothing in it reads or writes a row of another kind, so one kind cannot end another's listings,
and a kind that fails (an exception rolls its transaction back) ends nothing.

`move_kinds(conn, …)`, after every kind of the run (decision 4): a stored listing that came as a
plain card of kind K, while the search of its stored kind ran in this run, was complete and did
not see it, gets K's `operation` and `property_type`, `delisted_at = null` and
`last_seen_at = run_at`. No version is written (the kind is not content), and its price and the
rest come with the next sync of K: a rent that became a sale is stored for that day as a sale at
its rent. It is logged as a warning with both kinds, and the run ends with exit 1 that day.

`record_search_run` is called once per run, in a transaction of its own, when at least one kind
was synced. `search_runs` is unchanged: the rectangle is the same for the four.

### 2.6 `listing_details.py`: the pages (reader in 13.1, the old step out in 13.2)

No picture is downloaded or uploaded. `fetch_listing_page` (in `scraper.py`, with the
patterns, as today) also returns `specs`:
`parse_specs(page)` takes every `\{"id":"([^"{}]{2,40})","text":"([^"{}]{0,60})"\}` of the
page, name and text each decoded as a JSON string, the first of each name, at most 100 names
(`MAX_SPECS`). A page states 44 or 45 (section 0; a project's page 4), and no page of a house
or of a sale was counted: the cap is a guard against a page that is not what it should be,
set far above them because a read page is not asked again, and the reader logs a warning for
a page that reaches it. A pair that `jsonb` would refuse (the character 0, half a surrogate
pair, which JSON can write) is left out: stored, it would have the database refuse the row
of its page, and that page would be first in the queue of every later run.

`read_listing_pages(engine, kinds, max_pages, backlog=False, without_fee=False, pause=1.0,
deadline=None)`:

- **The queue**, read 100 at a time and read again after each 100, without the ids already asked
  in this run (a page that fails is asked once a run; another process that read a page
  meanwhile takes it out):

  ```sql
  select p.id, p.url
    from property_data p
    join listing_kinds k using (operation, property_type)
    left join property_pages g on g.property_id = p.id
   where p.delisted_at is null
     and (p.operation, p.property_type) in (<kinds>)
     and (:backlog or p.inserted_at::date > k.first_day)
     and (g.property_id is null
          or (g.status = 'failed' and g.attempts < 3 and g.checked_at < :now - interval '12 hours')
          or (g.status = 'gone'   and g.attempts < 3 and p.last_seen_at > g.checked_at))
     and p.id <> all(:asked)
   order by (g.property_id is not null), (p.operation <> 'rent'), p.inserted_at desc, p.id
   limit 100
  ```

  Never asked first, rents before sales, newest first; failed ones last and again after 12
  hours (three days until 2026-12-27: the failures are passing blocks of the portal); after three failed runs a page is left alone and `verify_db.py` counts it. A page
  answered 404 is `gone`; it is asked again only if a later sync still finds the listing, three
  times at most. Without `backlog` the listings first seen on their kind's first day are left
  out while more than 100 of them wait (`MAX_LEFT_OF_FIRST_LOAD`): they are the PC's, so the
  job does not read a first load through the proxy. It does read the last ones of it. A first
  load that was read always leaves some, the pages that failed then and the listings that had
  ended by then and are published again (6 of the 10 that came back in the first real run of
  13.2, with 810 of that day still ended); left out for good, as first written, they would
  have no gallery until somebody started the command with `--backlog`.
- **One transaction per page**: the row of `property_pages` (insert, or on conflict:
  `checked_at`, `status`, `attempts` back to 0 for a read page and one more otherwise (1 at a
  page's first failure);
  `cover_at_read` and `specs` only from a read page, and `picture_ids` only from one with a
  gallery, so a stored gallery is never emptied), and for a read page the publication date
  (written once, as today) and the fee (what the page states now, as today). A row that is
  `read` is left whole when a later reading of its page fails or finds it gone (the conflict
  clause has `where property_pages.status <> 'read' or excluded.status = 'read'`): the
  failure is logged and counted, and the app goes on showing the stored gallery.
- **Stops**: `max_pages` asked; `deadline` reached; the requests of the step (every attempt:
  `portal.attempts`, 2.2) passing `MAX_REQUESTS_PER_PAGE = 3` times `max_pages`, checked after
  each page; ten failures in a row or ten `gone` in a row, which
  raise with the count of pages read before and the error that repeated ("not the page of the
  listing", or a status), so the owner knows whether it is a block. A block is not ten bad
  pages: the rows of ten failures are put back as they were before the run (deleted
  if they were new), so they are asked again and none counts towards a page's three failures.
  The rows of ten `gone` stay: put back, the same ten would come first in the next run and end
  it too, and so every run after it; as they are, they wait for a sync that still finds their
  listings. A run in which every page failed, from two to nine of them, ends with an error as
  well (a small batch would otherwise end well with nothing read); its rows stay `failed`.
- **Its last line**: `Pages: 100 asked, 97 read (9 of projects), 2 gone, 1 failed; galleries
  11 to 41 pictures; 71 with a date, 64 with a fee; 3 waiting, 12 of the first load waiting,
  4 left alone`. For houses it also logs the fees as a share of the rent (how many under 2%).
- **Covers that changed**: counted per kind (`p.cover_id is distinct from g.cover_at_read`
  among read pages) and logged; no page is read again for it in this delivery (decision 6). The
  app shows the new cover first and the stored gallery after it. A page read while its
  listing has no `cover_id` (one the old code inserted between step 1 and step 5) stores
  `cover_at_read` null, and is counted here from the day 13.2 writes its cover although
  nothing changed: an overcount of those days' listings, in a logged figure only.

`--without-fee` (13.1, by hand, from the PC) is today's `--common-expenses` under the reader:
the same function with another queue (`without_fee=True`), inside `--max-pages`:

```sql
select p.id, p.url
  from property_data p
  join property_pages g on g.property_id = p.id
 where p.delisted_at is null
   and p.operation = 'rent' and (p.operation, p.property_type) in (<kinds>)
   and p.common_expenses_clp is null
   and g.status = 'read'
   and p.id <> all(:asked)
 order by g.checked_at, p.id
 limit 100
```

The read pages of listed rents with no stored fee, the one read longest ago first. The rows of
a kind's first day are among them (most rents are such rows): the command is the PC's. Each
is written as any read page, so a fee or a picture added since comes with it, and one that
fails is left as it was (above), `checked_at` included: it stays first in this queue and is
asked once more by each later command. For that reason ten pages gone in a row do not end a run
of this queue: the same ten would end every later one, until a sync ends their listings.
Without the command no read page would ever be asked again.

The reader's command: `python -m portal_inmobiliario.listing_details --max-pages N [--kinds K
[K ...]] [--backlog | --without-fee] [--pause S]`. `--max-pages` has no default, so the
command does not start without a number; the kinds are the loaded ones unless named; the
pause is 1 s. A kind that is named and not loaded ends the command before any request: its
queue would be empty, and "0 waiting" would read as a load that is complete. `--max-pages 0`
asks the portal nothing and writes nothing: it logs where the pages stand, and is the first
command of step 3.

Removed: `refresh_common_expenses` and `--common-expenses` in 13.1 (`--without-fee` does their
work);
`download_listing_details`, `_save_listing_details`, `SupabaseStorage`, `_download_picture`,
`_read_picture`, `MAX_IMAGES`, `BUCKET` and `scraper.picture_url` in 13.2.

### 2.7 `scripts/fetch_data.py` (13.2)

`python scripts/fetch_data.py [--kinds K [K ...]] [--max-pages N] [--dry-run]`

1. `run_at = now_in_chile()`; the engine; `create_missing_tables`.
2. (Was a clock check that stopped a PC set to another time zone. Since 13.1 there is nothing
   to check: `clock.py` gives Chile's time wherever the computer is, no other module asks the
   computer for its own, and `test_clock.py` holds that.)
3. Kinds: the argument, else `loaded_kinds`. A run started by a schedule
   (`GITHUB_EVENT_NAME == 'schedule'`, and `GITHUB_RUN_ATTEMPT` 1: "Re-run" keeps the event and
   raises the attempt) leaves out the kinds searched in the eight hours before it, the named ones too, and
   ends with exit 0 when none is left (2.12). One `PortalClient` for the searches.
4. For each kind: `search_kind`, `clean_listings`, `sync_properties` in a transaction. An
   exception is logged with the kind and the next kind goes on; the kind counts as failed. A
   short kind counts as failed too.
5. `move_kinds`, `record_search_run`.
6. Exchange rates and `assign_locations`, as today.
7. `read_listing_pages(engine, kinds, max_pages, backlog=False, deadline=run start + 90 minutes)`.
   `max_pages` is `MAX_PAGES_PER_RUN` when the argument was not given, and `--max-pages 0`
   skips the step.
8. `check_rates_fresh`, as today. An error of it, of `assign_locations` or of the pages step (a
   block) is logged and the next step goes on; then exit 1 if a kind or a step failed, or a
   listing changed kind, all named in the last lines of the log.

`--dry-run` does steps 1 to 4 (it creates no table) with `log_totals`, and in step 4: first it
lists, read-only, the stored ids whose hash differs from the scraped one with the columns that
differ (50 of them by name, and all of them counted by those columns); then it runs the real
statements of `sync_properties` and rolls the transaction back, logging the counts. It writes
nothing and reads no page.

`main()` runs inside `keep_awake()` (section 4), and so does the reader's command, so a PC
left alone does not go to sleep in the middle of a search or a batch.

What the totals cannot see is whether the paging skips results on a page that holds wrapped
ones. It was measured (section 0): every result from the second on comes from pages that
hold none, and the wrapped ids of a first page count as seen.

### 2.8 What a run may read

| | Expected | Stop |
|---|---|---|
| Search pages, four kinds | 225 to 250 (179 for the results, one more per area read, the furnished searches of the rents, one or two per split) | `MAX_SEARCH_REQUESTS = 500`, attempts included |
| Pages | the day's new listings, rents first | `MAX_PAGES_PER_RUN = 500` (100 until step 13, 2026-12-17), and 1,500 requests, attempts included (`MAX_REQUESTS_PER_PAGE = 3`) |
| Time of the pages step | 4.5 minutes for each 100 pages (run 21, 2026-12-17) | 90 minutes after the start of the run |

The stop of the search is about twice what a morning needs (500 against 225 to 250) and the
stop of the pages three times (1,500 against 500), when a page is answered at its first
attempt, as it nearly is from the PC (2,000 answers in 2,031 attempts) and as it was in the
one job whose log was read (2026-12-05, through the proxy: 30 search pages in 31 attempts, 6
pages in 6). Step 0 reads the attempts per answer in three more of the job's logs, and both
constants are set from them before step 5: the search's at twice the measured need, the
pages' at 3, or at twice the measured attempts a page, rounded up, when that is more.
Read instead on 2026-12-13, from the PC through the same proxy: 64 search pages in 67 attempts,
1,944 listing pages in 2,010 (1.03 each). Both constants stay, and the job's logs are not needed
for them.

The stops bound the requests and, through them, the bytes; not the time. An attempt may last
40 s (`REQUEST_TIMEOUT`, `portal_client.py:29`), so the searches of a bad morning can outlast
the job's 120 minutes, at which GitHub cancels it (6.2). A stop is checked between two
addresses, so a run may pass it by the attempts of one: 12 for a search page, 5 for a page.

### 2.9 Logging

`logging`, never `print`. One line per kind after its sync: `rent-apartment: 2,009 declared,
2,003 seen (0 only wrapped, 0 of them not stored), 33 search pages; 28 inserted, 12 updated,
1,963 unchanged, 25 ended, 2 reappeared, 0 of another kind; 14 covers changed,
40 versions recorded`, after one line per area read (2.3). The last line of the pages step (2.6).
`PortalClient` already logs answers and attempts per browser; the MB are read on the proxy's
dashboard.

### 2.10 Commands

```
# The job (the workflow line does not change)
python scripts/fetch_data.py

# From the PC (direct; the proxy cannot be used by accident, 2.2). Each is one line, and
# the same in PowerShell and in Git Bash.
python scripts/fetch_data.py --kinds rent-apartment --dry-run     # writes nothing
python scripts/fetch_data.py --kinds rent-house --max-pages 0     # search and sync only
python -m portal_inmobiliario.listing_details --kinds sale-house sale-apartment --backlog --max-pages 2000
                                                                  # the pages of a first load
                                                                  # (add --pause 4 after a block)
python -m portal_inmobiliario.listing_details --max-pages 600     # the pages that wait: new
                                                                  # listings, never a first load
python -m portal_inmobiliario.listing_details --without-fee --max-pages 500
                                                                  # read rents without a fee, again
python scripts/verify_db.py                                       # where the load stands
python -m unittest discover -s tests                              # no database, no network
```

### 2.11 Tests (`tests/`, standard library `unittest`; nothing is installed)

Hand-written cards as fixtures. `test_clean.py`: the hash of one rent card pinned to the value
the code of `8c2cfae` gives; a house; a sale (`furnished` is `None`, hash pinned); a project
("Estudio a 2 dormitorios" gives 0); a cover id with `MLA`. `test_search.py`: `_cards` on a
wrapped result; the starts an area is asked with (none, 2, 102; none alone for an area of
one result); the split at a total above
1,900 and at a full page of `_Desde_1802`; a first-page card kept only for an id no other page
gave; `furnished` for an id that came only wrapped in the furnished search; short or
complete from totals. `test_kinds.py`: `parse_kinds`
with spaces, with commas and with an unknown word. `test_pages.py`: `parse_specs` (first of a
name, 100 names), the gallery pattern. `test_database.py`: `DATA_COLUMNS` equal to today's 14
names, and the statements of a whole sync, with the hash of one card pinned (13.1 already,
because a wrong one writes a version of every listing). `test_clock.py` (13.1): Chile's time in
summer and in winter, and no other module that
asks the computer for its own. `test_fetch_data.py`: a kind that fails and the ones after it,
the stop on requests, a scheduled run that leaves out what was searched that day, a dry run that
commits nothing, the exit codes. The statements of the sync have no test database: they are
checked by `EXPLAIN` on the real schema while they are written, by the dry run, by the real run
from the PC and by `verify_db.py --write-checks`.

### 2.12 The schedule

**As seen on 2026-12-13** (the owner's Actions page, 13 runs): the schedule does start, 15 to 17
hours late. Four runs carry its event, each set for 09:07 UTC (06:07 in Chile): they started on
2026-12-09 at 21:00, 12-10 at 23:32, 12-11 at 23:23 and 12-12 at 22:06, Chile's time. All ended
green, so there is one search a day and the morning has the listings of the night before. GitHub
documents delays but gives no figure; others report 8 to 14 hours on new repositories, and that
another minute changed nothing (its community discussion 201738, without an answer of its staff).
So decision 10 is (a), and (b) only if the owner wants a fixed hour.

What it means for the net below: as late as the first, the second (12:07 UTC) starts between
about 00:00 and 02:30 of the next day. With the rule by date that 13.2 was pushed with, it would
count as that day's search, the first would then find it done, and one that starts just before
midnight would leave 46 hours between two searches. So the rule looks at the hours since the last
search (`SEARCHED_LATELY`, eight) and not at the date.

The rest of this section is what was known on 2026-12-07.

No scheduled run of the workflow had started. On 2026-12-07 the Actions page listed five runs
of "Daily sync": the last three say "Manually run" (2026-12-05 at 13:25, 2026-12-06 at 09:37
and 2026-12-07 at 10:42, the owner's), and the two before them fall in hours in which no
schedule was due (the first one, set on 2026-12-04, was taken out three hours later, before
its hour, and none was back on `main` until the afternoon of 2026-12-05). The schedule set
for 11:00 UTC did not start on 2026-12-06, and the one set for 11:23 UTC (08:23 in Chile's
summer time) had not started by 10:37 on 2026-12-07, when the hour was changed. The runs
started by hand work. The file is valid and on the default branch (GitHub names `main` as
the head of the repository), so the reason is not in the repository; nor does GitHub's
status page declare an incident on those three days (its newest was of 2026-12-04, 01:00
UTC). GitHub's documentation says a scheduled run can start late and, under load, be
dropped, but none out of two is more than that explains.

A day's first run does the same whoever starts it, so no step of section 3 waits for the
schedule: step 0 asks for green runs, however they were started. A run started by hand takes
the branch chosen under "Use workflow from": that is `main`, the job's code (the run of
2026-12-07 was started from `web-app`, which held the same commit that day). From a branch
whose pipeline is older it does the old job, and fails at its first insert once 011 is
applied (1.4). From 13.2 a run started by hand searches every kind it is told, the ones a
scheduled run searched that morning too: so by hand only on a day the Actions page shows no
run. A job that runs only when the owner starts it is not what was asked for, though, so the
schedule is settled alongside (decision 10). What was done, and what is named:

- **The hour** (pushed on 2026-12-07, `8c2cfae`): `7 9 * * *`, 06:07 in summer and 05:07 in
  winter. A try, not a repair: if GitHub only starts scheduled runs late, one that starts up to
  an hour and a half late is done by about 08:00; if it drops them, the hour changes nothing.
  Listings are
  published during the day, so an earlier run loses nothing.
- **A second schedule as a net** (with 13.2, where `fetch_data.py` is written again): a later
  one, `7 12 * * *`. A run started by a schedule leaves out the kinds searched in the eight
  hours before it (`max(last_seen_at)` of the kind) and ends at once when none is
  left; so the second does nothing on a normal day and everything on a day the first never
  started. A run started by hand always does what it is told, and so does one started again
  from the Actions page. After a first run that started and left kinds unsearched, the second searches those and reads pages again, with counters
  of its own: the stops of 2.8 are a run's, not a day's (6.1). Unsearched are a kind whose
  search or sync raised (nothing of it was written, and the first run went on with the next
  kinds, 2.7) and, after the stop at `MAX_SEARCH_REQUESTS`, the kind it stopped on and every
  later one. A kind that came short was written (2.5) and is left out: it is searched again
  the next morning.
- **A start from outside GitHub**, if three mornings at the new hour do not start either
  (decision 10): a `pg_cron` job in the same Supabase project that calls the workflow's
  dispatch address through `pg_net` at an exact minute, with a token limited to this
  repository's Actions kept in Supabase Vault. It is not in the counts of this delivery: if
  the owner chooses it, it is specified and approved on its own. It would be one token made
  by the owner, one more migration (numbered 014, after this delivery's four: `migrate.py`
  applies whatever file is not applied yet, so it may come before 011 to 013; applied alone
  like every migration, section 3), a check in `verify_db.py` that the job is there, and one
  more push,
  for an input of the workflow: the outside start arrives as a dispatch, which 2.7 takes as
  started by hand, so without an input that makes it leave out the kinds already searched, a
  morning on which GitHub's schedule starts too would search every kind twice through the
  proxy. The schedule in the workflow is then the net and no longer the start.

## 3. Delivery order

Rules for every step:

- After it the job and the deployed app are right, and the owner can stop for a week.
- Code of before this milestone never meets a row of another kind: its bundles read
  `listings_v` (rent apartments only, until 012), and its `fetch_data.py` cannot write after
  011. Its reader as a command (a checkout of before push A) is not stopped by 011: it is
  kept from being started only by the rule on old pipeline code below (1.4).
- Each bundle asks `all_listings_v` only for the kinds it can show, in every request, by id
  too: A `operation = 'rent' and property_type = 'apartment'`, B `operation = 'rent'`, C the
  mode's (C alone has one request by id without a kind: the export of the marks). So Vercel's
  "Promote to Production" of an earlier deployment is safe at any time.
- A migration that adds a column goes before the code that writes or reads it; a table leaves
  `database.py` before it is dropped.
- `migrate.py` and a local sync are never started while the job runs (the Actions page shows
  it; from 010 on `verify_db.py` prints the newest writes).
- A push of Python only is made from a branch cut from `main` that holds only its commits, so
  it carries no unfinished web work and Vercel builds nothing (`web/vercel.json` builds only
  when `web/` changed). Documentation goes in commits of its own: amendment 22 and the six
  rows of section 9 in `docs/web-app-design.md`; in `README.md` the commands,
  the proxy rule of 2.2 and the new files; in the conventions also how the search is paged (2.3),
  the pitfalls "Covers" and "Filters", and the rule that pipeline code from before step 5 is
  never run again once step 7 is done; `sql/README.md`. Each is changed with the push that
  makes it true.
- `main` moves without the branch: the owner edits the workflow on GitHub (two commits after
  `8c2cfae`, up to `8d73ce3` on 2026-12-13, on `daily-sync.yml` alone). So before each push the
  branch takes in `origin/main` by a merge, with the owner's file as it is there, and a push is
  never forced.
- A migration file reaches `main` with the code of its step, and `verify_db.py` in the state
  that matches it (1.6): 010 with push A (it is applied before, from the working tree, step
  1); 011 with the push of step 5 (applied at step 6: its write-check passes before and
  after); 012 in a push of its own at step 14, once it is applied and verified; 013 with the
  push of step 15, before it is applied. The owner runs `verify_db.py` from the working tree
  of the branch, whose state is the database's.
- `migrate.py` applies every pending file and takes no file name (`migrate.py:65-69`). So
  before each of its four runs, `python scripts/migrate.py --dry-run` must name the file of
  that step and no other; if it names another, nothing is applied. A file is written into
  `sql/migrations/` only when its step is next: 011 with the commits of step 5, 013 with
  those of step 15, after 012 is applied. While 011 waits between the push of step 5 and
  step 6, no other migration is run.

**Step 0. Entry.** Milestones 12 and 13 are on `main` with the job's new hour (pushed on
2026-12-07), `python scripts/migrate.py --status` shows 001 to 009 applied, `python
scripts/verify_db.py` passes, and the job ended green on three mornings, however each was
started (2.12: by hand it is started from `main`; no scheduled run had started by then, and whether
one does is decision 10, which is settled alongside and holds up no step). Three readings are
taken there, each the
baseline of a later step: the job's "reappeared" count (how often today's search misses a
listing: for risk 3); one day's use on the proxy's dashboard (6.1); and the attempts per
answer (for the stops of 2.8). The first and the third are three lines of the job's log
("Sync done: …", and "Portal (chrome): … answers in … attempts" for the search pages and
"Portal (safari_ios): …" for the pages), which the owner copies from the Actions page, as
the dashboard is theirs to read.

### Milestone 13.1

**Step 1. Migration 010** (database; from the working tree of the branch). Applied on
2026-12-13, and `verify_db.py` passed right after it.
- After it: the job (old code) inserts with the two defaults and keeps storing covers; the app
  (pre-A) reads `listings_v`, proved equal.
- Undo: the rollback block of 010. Until step 5 (from then the pipeline writes the columns);
  after step 3 it also loses the pages read, which the batch can read again. After step 2 the
  undo has an order: first Vercel is put back on the deployment from before A and the Python
  of push A is reverted, and only then the block runs, because it drops `all_listings_v`,
  which bundle A reads.
- Before it: the app is closed in every tab, and no run is writing (the Actions page shows
  none in progress, and none was started on the PC). `verify_db.py` does not answer that this
  once: the one of this tree expects 010, and until it is applied it fails and prints no newest
  writes. From the day `database.py` declares the two tables until this step is
  done, no other command of the pipeline is run from this checkout: `scripts/fetch_data.py`,
  `python -m portal_inmobiliario.exchange_rates` and `scripts/import_geo_data.py` each begin
  with `create_missing_tables`, which would make the two tables ahead of the step. They would
  be empty and closed and the step would still work, but it is a change of the database that
  was not asked for.
- The owner approves and runs: `migrate.py --dry-run` (it must name 010 alone), `migrate.py`,
  then `verify_db.py`. If `migrate.py` ends with `lock timeout`, nothing of the file was
  applied and the same command is run again (1.3). If V7 prints 404 (`PGRST205`) for
  `all_listings_v` right after it, the API has not read the new schema yet, and
  `verify_db.py` is run once more.

**Step 2. Push A** (`main`, Vercel builds A). SQL: file 010. Python: the declarations of
`database.py`, `kinds.py`, the proxy rule, the reader as a command of its own with
`--without-fee` in the place of `--common-expenses`, `parse_specs`, the
gallery of 2.4, `awake.py` (section 4), `clock.py` (2.7), `verify_db.py` in its
state with 010, `tests/`. The daily step is untouched. Web: pictures from the portal, the
gallery and the specifications (5.3).
- After it: the job runs the old steps; its log must still say "through the proxy". The app
  shows every cover from the picture server (until step 5 its id is the stored cover's,
  through the view; from step 5 the card's), and the cover alone in an open listing.
- Undo: Vercel, promote the deployment before it. Complete until step 5 (the old code keeps
  storing covers until then); after step 5 a pre-A bundle shows listings first seen since
  without a picture; after 012 it does not load. The Python part: `git revert`, until step 5.
- The owner approves: the push.

**Step 3. The 2,012 pages, from the PC** (database).
From a connection the portal answers. It answered the owner's at the first attempt on
2026-12-07; on 2026-12-13, with the PC in another time zone, it gave the verification page to
17 requests of 17, and why was not found out. So the 20 pages come first, and if they end in
"not the page of the listing" the step waits for the other connection: nothing after it in
13.1 needs the pages, only step 5 does (at most 100 waiting), and the app shows each cover
meanwhile.

First `python -m portal_inmobiliario.listing_details --max-pages 0`: it asks the portal
nothing and writes nothing, and it is the first time three of the reader's statements meet
the real tables (the loaded kinds, where the pages stand, the covers that changed). Its last
line gives two figures, the pages waiting and the ones "of the first load waiting": together
they are the listed listings, and most are of the first load. Then
`python -m portal_inmobiliario.listing_details --backlog --max-pages 20`, its last line read,
then `python scripts/verify_db.py` (the first time V6 has a page to count, 1.6), and
then the same command with `--max-pages 2100`. 2,012 × 2.34 s = 79 minutes; 2,012 × 188 KB = 378 MB of
the home line; nothing through the proxy: the line "Portal requests as safari_ios, …" of each
command's log must say `directly` (it is the second one, after the one on the PC staying
awake).
- After it: the app shows the whole gallery of every listing read. The job is untouched.
- Undo: none needed.
- The owner approves: the three commands (the first only reads, the other two write).

### Milestone 13.2

**Step 4. Dry run and one real run, from the PC** (database; code of the working tree, after
that day's job ended).
Done on 2026-12-13, through the proxy at the owner's word (the portal refused the PC's own
connection: 10 of 10 requests). The dry run: 1,950 declared and 1,949 seen in 32 search pages,
9 stored listings with another content, each with the column that changed. The real run: 15
inserted, 9 updated, 19 ended, 10 reappeared, 56 covers changed, 19 pages read of 19 asked, 4
minutes, exit 0, and `verify_db.py` passed after it.
- `python scripts/fetch_data.py --kinds rent-apartment --dry-run`. It must show: `declared`
  and `seen` within the allowance; the ids whose hash differs are the changes since the
  morning's job (a dozen or so, never hundreds), each with the content column that changed
  (`bedrooms` alone only for an "Estudio…" text, 2.4; `furnished` alone for a listing that
  today's paging of the furnished search lost that morning, 2.3: none or a handful). An id whose
  hash differs while every
  content column is equal means the new code computes the hash otherwise: nothing is pushed.
  The counts of the rolled-back sync look like a day's (a few dozen inserted and ended, 0 of
  another kind).
- `python scripts/fetch_data.py --kinds rent-apartment`: the first real run of the new
  statements, where the owner watches it and not on GitHub.
- After it: the job (still the old code) works on the same rows; the app is unchanged. If a
  listing with an "Estudio…" text is stored by then and the push of step 5 waits, the old code
  writes its 2 back the next morning, once, and the new code changes it again after step 5:
  three versions where one was due. So the push goes the same day.
- The owner approves: the dry run (about 33 search pages and a transaction that is rolled
  back) and the real run.

**Step 5. Push of the pipeline by kind** (`main`; no build on Vercel), with file 011 and the
write-check of 1.4. Before it `verify_db.py` must print at most 100 pages waiting for
`rent-apartment`. Right after step 3 it does; days later the listings first seen since are
waiting, and `python -m portal_inmobiliario.listing_details --max-pages 600` from the PC
reads them first (no `--backlog`: they are not the first load's), with the owner's yes.
- After it: the job syncs the loaded kinds (one), reads the day's 25 to 78 pages, stores no
  cover. The app (A) shows a new listing's cover at once.
- Undo: `git revert`, **only until step 6**. From step 6 the old code cannot write and from
  step 7 it must not run: the fallbacks are then the workflow line with `--kinds
  rent-apartment`, or the workflow disabled in GitHub, and a fix that goes forward.
- The owner approves: the push.

**Step 6. Migration 011** (database), after one green run of the job with the new code.
Done on 2026-12-13: the job ended green that day (1,949 seen, 6 pages of 6), 011 was applied,
and `verify_db.py --write-checks` passed, V9 included.
- After it: nothing visible. Old pipeline code fails at its first insert (1.4).
- Undo: `set default` on both columns, only until step 7.
- The owner approves and runs: `migrate.py --dry-run` (011 alone), `migrate.py`,
  `verify_db.py --write-checks`.

### Milestone 13.3

**Step 7. Houses for rent, from the PC** (database; commands in section 4): 350 listings and
their pages, about 25 minutes. Done on 2026-12-13 from a Mac in Chile (section 4): 354
listings, 354 pages read, none failed.
- After it: the job syncs two kinds from the next morning (about 7 search pages more) and reads
  the pages of new houses inside the cap. The app (A) asks for apartments: no house on screen.
- Undo, at any time: `scripts/export_user_state.py` first, then `delete from property_data
  where operation = 'rent' and property_type = 'house' and inserted_at >= '<load day>'`
  (history, pages and marks go by cascade, which is why the export comes first) and `delete
  from listing_kinds` for the kind.
- The owner approves: each command that writes, and the dry run.

**Step 8. Push B** (Vercel builds B): the type filter, the House tag, the land, the Project
tag, `fees unread` (5.3). It asks `operation = 'rent'`.
- After it: houses in the app. The job is untouched.
- Undo: Vercel, promote A, at any time (houses leave the screen; marks made on them stay
  stored and unseen).
- The owner approves: the push.

### Milestone 13.4

**Step 9. Sales: the first searches, from the PC** (database): 15,502 listings. Houses: done
on 2026-12-13 from the Mac (section 4), 4,752 listings, their pages read in the same sitting.
- After it: the job syncs four kinds from the next morning: 225 to 250 search pages, the pages
  of new listings up to 100 with rents first, never a first-day row; 17 to 25 minutes. The app
  (B) asks for rents: no sale on screen.
- Undo, until step 12 (after it with the export first): the delete of step 7 for the two
  kinds; or, to stop paying for their searches and keep the rows, the workflow line with
  `--kinds rent-apartment rent-house`.
- The owner approves: the dry run and the searches.

**Step 10. Sales: the pages, from the PC** (database): eight batches of 2,000 over four days or
more (section 4). Nothing changes for the job or the app. A stop in the middle costs nothing.

**Step 11. Measurements** (read-only, the assistant): section 7 names them. They set the
constants of sale mode and say whether the view needs the index. Done for the houses on
2026-12-13 (the end of section 7), and for the apartments on 2026-12-16: 22 sales have an
impossible price per m² (8 under 20 UF/m², 14 above 500). The owner decided that the sales need
no price limits, so section 5.4 stays as it is.

### Milestone 13.5

**Step 12. Push C** (Vercel builds C): sale mode (5). Before C is written, 5.1, 5.2 and 5.7
are checked once more against the code of that day: their line numbers are those of
`cd623fa`, bundles A and B change those files, and the last corrections to the rules of
loading and of the focus had no independent check (the header). Before the push: one more
batch from the PC for the pages of the listings first seen since step 10 (`python -m
portal_inmobiliario.listing_details --max-pages 600`, no `--backlog`), and the check on the
phone against the real data (5.7).
- Brought forward to 2026-12-14, before steps 9 and 10 are done for the apartments: the mode
  shows what is loaded. The batch from the PC does not apply (the loads run from the Mac), and
  the check of 5.7 was made on the PC against the real rows. The apartments come on screen by
  themselves at the first opening of the app after their search, with no push.
- After it: two modes. The job is untouched.
- Undo: Vercel, promote B, at any time.
- The owner approves: the push.

**Step 13. The cap** (decision 2), with a week of the "waiting" figure and the price of the
plan: `MAX_PAGES_PER_RUN` stays 100 or becomes 200, one line pushed as in the rules. Undo: the
line back.
- Done on 2026-12-17, with 500 and not 200, by the owner's decision: 816 listings were new in the
  49 hours up to that morning's run, which read its 100 pages and left 72 sales waiting. A run
  asks only for what waits, so the cap is a bound and not a target. At 400 pages a day it is
  about 3 GB a month through the proxy, by the figures of decision 2. A GB costs the owner one
  dollar (2026-12-17), so about 3 dollars a month.

### Milestone 13.6

**Step 14. Migration 012** (database; from the working tree). The four weeks it was to wait were
for the stored covers, which are gone (decision 5). Then `verify_db.py` in its state with
012, and the push of that commit (SQL and Python only: Vercel builds nothing and the job's
code does not change).
- After it: bundles from before A do not load; everything else is as before.
- Undo, until step 15: the rollback block written in the file (1.5), applied as a new
  migration, with `verify_db.py` back as it was before 012.
- The owner approves: the migration (`migrate.py --dry-run` must name 012 alone: file 013 is
  not written yet) and the push.
- Written on 2026-12-15 (Chile). The storage policy of 005 is not in 012: `storage.objects`
  belongs to `supabase_storage_admin`, which `postgres` is no longer a member of, so its `drop
  policy` would roll the whole file back. The owner deletes it in the dashboard (Storage,
  Policies), and `verify_db.py` with 012 expects no storage policy. The proof of 012 was run
  read-only on the live rows before the file was applied, with its view as a subquery: same
  44 columns, same rows, same JSON.
- Applied on 2026-12-16 at 17:10 (Chile), once the first load had ended (17,900 listed, no page
  waiting, 3 failed) and nothing else was writing. `verify_db.py` passed whole, and the live app
  showed both modes.

**Step 15. The table and the empty bucket go** (cannot be undone; the files went on 2026-12-13): a
push that takes `property_pictures`
out of `database.py` and the two storage secrets out of the workflow if nothing else reads
them, with file 013 and `verify_db.py` in its state with 013; then migration 013 (the dry run
names it alone); then the
owner deletes the empty bucket in the dashboard.
- The owner approves: the push, the migration, and the bucket's deletion, each on its own.
- Written on 2026-12-16. Checked before it, read-only: nothing in the database depends on the
  table or names it, no listing has a cover that only the table knows, and the bucket holds no
  file. `SUPABASE_URL` left the workflow too: only `verify_db.py` takes it, which the job does not run.
- Applied on 2026-12-16 at 17:47 (Chile), after its code was on `main`; `verify_db.py` passed
  whole. The empty bucket is the owner's to delete.

What the owner approves in all: 4 migrations, 6 or 7 pushes (A, the pipeline, B, C, the one
of 012, the clean-up, perhaps the cap; the push of 12 and 13 with the job's hour was made on
2026-12-07), 3 dry runs, one
`--write-checks`, and about 21 commands from the PC that write. They are asked for step by
step, about 15 times and not 35: one question names everything its step runs, and the
deletion of step 15 is asked on its own. If decision 10 ends in the start from outside
GitHub, that adds a migration, a token and a push, approved on their own (2.12).

## 4. The first load, from the owner's PC

From 2026-12-13 the owner is abroad, and the loads run from a relative's Mac in Chile instead:
one file with the project's own modules inside it, run with `uv` (which brings its Python), one
word per kind (`casas-arriendo`, `casas-venta`, `deptos-venta`). It does the two searches and
the pages of the tables below in one command, at most 6,000 pages a day, and the same command
goes on after a stop, since what is done is in the database. The file holds the database's
address: it is not in this repository, it is deleted when the loads end, and the password is
changed then. It carries the code of `d5e3fd9` and must not run after milestone 13.6, whose
tables it does not know. What follows holds for the PC, and for the Mac wherever it speaks of
the portal.

Before it: step 6 is done. No prefix and no setting is needed for the direct route (2.2), and
the PC may be in any time zone (`clock.py`).

The owner's PC goes to sleep after about 15 minutes without use (it slept from 07:46 to 08:39
on 2026-12-07 and paused everything that ran), and a batch runs for 78 minutes. So the two
commands of the pipeline ask Windows not to sleep while they run: `keep_awake()`, a context
manager in a new `awake.py` that calls `SetThreadExecutionState` through `ctypes` (standard
library: nothing is installed and no setting of the PC changes; it ends with the command; on
GitHub's Linux it does nothing). The screen may still turn off. Closing the lid still suspends
the PC: the lid stays open and the charger plugged in. If it sleeps all the same, the same
command goes on where it stopped. First used, and so checked, by the batch of step 3.

**Houses for rent (step 7), one sitting of about 25 minutes:**

| # | Command | What it does | Read before going on |
|---|---|---|---|
| 1 | `python scripts/fetch_data.py --kinds rent-house --dry-run` | about 7 search pages, writes nothing | about 350 declared and seen, within 3%; the totals of every page; how many came only wrapped (one at most) |
| 2 | `python scripts/fetch_data.py --kinds rent-house --max-pages 0` | the first search: about 350 inserted | its line of 2.9; a short search is refused whole and is simply run again |
| 3 | the same command again, the same day | inserts what the first pass missed, on the same date, so none of them looks "first seen" the day after | a handful inserted at most |
| 4 | `python -m portal_inmobiliario.listing_details --kinds rent-house --backlog --max-pages 20` | 20 pages, 47 s | 20 read; galleries, dates and fees counted |
| 5 | the same with `--max-pages 400` | 330 pages, 13 minutes, 62 MB | 0 waiting |

**Sales (steps 9 and 10), four days or more:**

| Day | Command | Pages | Time | Home line |
|---|---|---|---|---|
| 1 | `python scripts/fetch_data.py --kinds sale-house sale-apartment --dry-run` | about 190 search pages | 10 min | 6 MB |
| 1 | `python scripts/fetch_data.py --kinds sale-house sale-apartment --max-pages 0`, twice | 2 × 190 search pages | 19 min | 12 MB |
| 1 | `python -m portal_inmobiliario.listing_details --kinds sale-house --backlog --max-pages 20`, then the same for `sale-apartment` (20 more if its last line counts no project) | 40 | 2 min | 8 MB |
| 1 | `python -m portal_inmobiliario.listing_details --kinds sale-house sale-apartment --backlog --max-pages 2000` | 2,000 | 78 min | 376 MB |
| 2 | the same | 2,000 | 78 min | 376 MB |
| 3 | the same, three times | 6,000 | 3.9 h | 1.1 GB |
| 4 | the same, three times (the last ends by itself at 0 waiting) | 5,462 | 3.6 h | 1.0 GB |

**Read in the sale dry run, before the first search:** per kind, `seen` against `declared`
(within 3%; if not, the reason is found first); the total of every page of each area, which
shows how far the totals move; the ids that came only wrapped (one per area at most) and what only
each area's first page gave (2.3); the number of areas and of search pages (about 13 areas,
about 190 pages); no card outside the
rectangle. **If a first search is refused as short on every try:** nothing was written (2.5
refuses it whole). The log's line of each area (2.3: its largest total against its distinct
ids) shows which came short; the rule, or the paging, is corrected in code and tried again
with `--dry-run`. No argument forces a short first
search through.

15,502 × 2.34 s = 10.1 hours and 15,502 × 188 KB = 2.9 GB for the sales; with the rents of
steps 3 and 7, 17,864 pages are 11.6 hours and 3.4 GB (2.2 to 4.0 GB at 124 to 222 KB a page).
Nothing of it goes through the proxy. One batch a day on the first two days because 2,001 pages
in 78 minutes went through once without a block, and more than that in a day was never tried.

- **After a stop** (Ctrl+C, sleep, a lost connection): the same command. Each page is its own
  commit and the queue holds only what was not asked.
- **After a block** (the command ends at ten failures in a row and names the error that
  repeated): wait some hours; go on with `--pause 4 --max-pages 500`; then another connection
  (the phone's). A page that keeps failing alone is marked `failed`, comes back after three
  days, and after three such runs is left alone and counted by `verify_db.py`: the load ends at
  "0 waiting", not at "0 failed". The proxy for what is left (`PORTAL_USE_PROXY=1`; all the
  sales would be 2.9 GB) only by the owner's decision at that moment.
- **The job meanwhile**: it searches a kind from the morning after its first search, and never
  reads a first-day page. A batch may run while the job runs: they write the same rows of
  `property_data`, but a page is one short transaction on one listing, so the sync waits a
  moment for it at most, and a page waits for its kind's sync to commit.
- **Where the load stands**: `python scripts/verify_db.py` prints per kind: listed, pages read,
  gone, failed, waiting.

**A listing whose page was not read**, in a bundle that shows its kind: the card's cover alone
and no request for a gallery; price, rooms and area from the card; listing date unknown (no
days on market, never matched by the days filter, last in the date order, as the first-day
rows of today); a rent says `fees unread` where a read one says `rent only`; a house's land
is the card's total area where the card gave one, else `—`; no specifications. Nothing
of a sale's price is missing. Sales are on no screen before
step 12 and the pages of the houses are read in the sitting of their search, so in practice
only a day's listings above the cap and the failed pages are ever seen like this.

## 5. Web app

Three bundles. A (13.1): pictures, gallery, specifications. B (13.3): type filter, houses,
projects. C (13.5): the two modes. Each asks only for the kinds it shows (section 3).

The data contract (`data/schema.ts`, from which the column list is derived, and
`api/supabaseApi.ts:118, :139`, which name the view): A reads `all_listings_v` without
`cover_path` and with `cover_id` and `page_read_at`; B adds `operation`, `property_type` and
`is_project`; C adds nothing. `property_pages` gets a schema of its own (`property_id`,
`picture_ids`, `specs`) and one `Api` method, `fetchListingPage(id)`. No value is added to an
enum a deployed bundle checks, so no bundle drops a row.

### 5.1 Loading

| | Requests | JSON | Sent (gzip, about a seventh) |
|---|---|---|---|
| Rent mode (2,362 listed after 13.3) | 3 pages of 1,000 by keyset, as today | 2.5 MB | 0.35 MB |
| Sale mode (15,502), only when it is chosen | 16 pages | 16 MB | 2.3 MB |
| An open listing whose page was read | `property_pages` by key: `picture_ids`, `specs` | 1 to 3 KB | |
| Pictures | none to Supabase or Vercel: the browser asks the picture server | | |

- One chain of requests per mode (`api/paging.ts`, unchanged but for a progress callback). Two
  chains by type are the named remedy if the whole sale load takes over 8 s in the check of
  5.7 (on the phone, before push C); step 11 times only a mode's first request (risk 6).
  **Since 2026-12-16 three chains, by the last digit of the id** (amendment 32 of the web design):
  the whole load had reached 14 to 19 s.
- Query key `['listings', 'active', op]`; `staleTime` 4 hours (30 minutes before): the data
  changes once a day, and a sale load is 16 requests. `gcTime` 24 hours and no refetch on
  focus, as before. A connection that comes back reads a mode again only if it is older than
  that. A load the user leaves for the other mode is not cancelled: it ends on its own, and the
  mode is there on the way back.
- The first view waits as today (`useListingsData`, `AppShell.tsx:230-251`). A change to a
  mode that is not in memory keeps the view, the map with its camera and `MarksProvider`
  mounted: the list or the table shows `Loading listings for sale… 7.000 of 15.502` (the total
  comes with the first page) and the map shows no marker.
- How: `Listings` (`AppShell.tsx:283-300`) puts a line in the place of the whole view while
  `pending || listings.isPending`, and an alert for `listings.isLoadingError`. Both are true
  again for a mode that is not in memory, so both are kept for the first view:
  `listings.isPending` joins the terms the `shown` ref already guards in `pending` (the
  searched area, the kept listings), and `shown` stays true once it was (today nothing can
  turn it back; a query per mode could). After the first view `ListingsView` stays, and
  `Listings` gives it what the mode on screen has: its rows and its kept listings; while it
  loads, or after a load that failed, `NO_ROWS`, no kept listings and `waiting` (`Waiting` of
  `features/list/resultsParts.tsx`: `{ failed: null }`, or the error's code and its `retry`).
  How far a load is sits in a store of its own (`useLoadProgress`), which only the loading text
  reads: a page that arrives draws nothing else again. A mode loads until the kept listings asked
  for as its rows arrive have answered as well (one request more, with the whole count in the
  loading text), as the first view waits for them today (`:244-248`): not at all when there is
  none to ask, and no longer once that request has failed (the mode shows without them,
  as the first view does). It is waited for once per mode: a mark per mode, set when the
  mode first shows and never taken back, as `shown` is today (`:243-249`), so a kept
  listing that joins later takes nothing away (`:238-242`): a favourite the portal
  dropped, marked on another device; or a mark made in the other mode, which is one more
  id of this mode when it is on screen again (below). That holds only if the rows that
  stand in while a longer list is on its way are the mode's own
  (`data/listings.ts:41-43`), so `useListingsData` calls `useMarkedListings` once per
  mode, each with its mode's ids, and reads the one of the mode on screen. One call
  whose key changed with the mode would be given the kept listings of the mode before
  (`keepPreviousData` hands on the data of the query that observer last had with data,
  `queryObserver.js:348, :420`), and a mode reached again would be without its own for
  one request. With a call per mode the signal is today's (`:248`): the request is on
  its way while `marked.isPending` and `marked.fetchStatus` is `fetching` (a reading that is
  `paused`, without a connection, is not waited for).
- While the rows of the mode on screen are not there (it is loading, or it failed), two rules
  hold, however that mode was reached: by the selector, or by Back and Forward onto an entry
  of it after a reload or in a restored tab, which run nothing of `setMode`.
  - **Nothing is open.** An `id` or a `loc` stays in the address and is not shown.
    `ListingsView` gates the pair once (both null while the mode's rows are not there), and
    what is under it reads that pair and no longer the address: its own `open` and the map's
    `selectedKey` (`AppShell.tsx:346, :489`) and, as props, `SidePanel`
    (`SidePanel.tsx:91-99`), the table (`ListingsTable.tsx:45`) and `MarksProvider`
    (`MarksProvider.tsx:58`). With the header these are every reader of `id` and `loc` in
    `web/src`. Left on the address, the table would use the `id` up while it has no rows and
    neither go to its page nor bring its row into view later (`ListingsTable.tsx:60-71`),
    and the map would count a `loc` as answered before its building exists and not pan to
    it (`Highlight.tsx:47-55`). The header's `covered` (`AppShell.tsx:80`) is outside that
    view: it reads `ready` of `useListingsData()`, which is true only while the mode on
    screen has its rows. The Export button (`:115`) reads `started`: it stays once the first
    view has shown, since the export needs no row of the mode (5.5). So no panel says `Listing X is
    not among the active listings` (`DetailPanel.tsx:41-48`) over rows that are still on their
    way, the phone's header is not covered and the selector can be used. When the mode has
    loaded the panel opens and takes the focus, as any panel that opens (on a first load
    the view is built with it open, and no focus is placed). Its kept listings are there by
    then (a mode loads until they have answered, and one reached again has those it had,
    above; they are asked for only once the rows are there, `:237`): an `id` that is not
    among the rows is the kept listing, or is unknown and treated as today, and a `loc`
    has its building or has none.
  - **No count is stated.** The heading of the list and of the table and the phone's button
    get `waiting`, and the two live regions `notice`, which take the place of the count;
    `shown` is null only for the phone's sheet. While the mode loads, the heading of the list and
    of the table (`resultsParts.tsx:25`) and the button under the phone's map
    (`AppShell.tsx:514-537`) say the loading text; the two live regions (`FilterBar.tsx:216`,
    `FilterSheet.tsx:123`) say `Loading listings for sale…` once, never `0 of 0 listings match.`;
    the sheet's button says `Show listings`; the `Pager` is not drawn (over no rows its live region
    would say `Page 1 of 1`, `Pager.tsx:36-41`), nor an empty message or `Clear filters`. After a
    failed load the heading says `Listings for sale not loaded` (the mode as the loading
    text names it), and the error's text and `Retry` are in the place of the rows, where
    the empty message goes (`NoResults`, `resultsParts.tsx:132`). That box has no
    `role="alert"`: the two live regions say the error's text, and an alert would say it
    a second time (the alert of the first view, which has no bar, keeps its role,
    `AppShell.tsx:300-303`). So a failed load takes away nothing that can have the focus,
    and places none: the heading is one element (`data-results-count`) from the loading
    text to the error and to the count, with the focus it may have (it gets it when a
    panel closes over no rows, `SidePanel.tsx:179-212`), and the order's `Select` stays
    next to it. `Retry` goes as it is used, so its click gives the focus to the heading
    first, as `Show` of the discarded line does (`resultsParts.tsx:97-105`); the heading
    says the loading text one task later, when TanStack Query has told React that the
    reading is pending again (`notifyManager.js:7`). Rows, a header of the table, a pager
    or `Retry` that had the focus when Back or Forward changed the mode leave it on the
    page, as a traversal that takes a row away does today.
- `useKeptIds` (`:210`) keeps the ids it asked for per mode, and a mode's list grows only
  while that mode is on screen, from its rows. `useMarkedListings(ids, op)` has `op` in its
  key and in its request (section 3: a bundle asks only for the kinds it shows) and is
  called once per mode (above); the call of a mode that was never on screen has no id and
  asks nothing (`enabled`, `data/listings.ts:53`). A marked id of the other mode comes back
  with no row, as an id that was deleted does today: a mark made in one mode is one more
  id, and one more request, of the other when that is on screen again.
- Without a connection TanStack Query does not let a reading fail: it waits for one
  (`fetchStatus` is `paused`) and goes on by itself when it is back. That is shown as a load
  that failed (`No connection to the server…`, with `Retry`), in the first view of the app
  too, and the listings appear once there is a connection. The searched area and the kept
  listings are waited for only while their reading is on its way.
- A mode that fails to load keeps the heading of the list (of the table, in the table view)
  and shows the error's text with `Retry` in the place of its rows (above); the map stays.
  On a phone in the map view that place is hidden (`SidePanel.tsx:101`): there the button
  under the map shows `Listings for sale not loaded`, the error's text under it, and `Retry`
  where it shows the count and `See the list`, and a tap on it retries. It stays the same
  element (`data-see-list`), with the focus it may have.
- `whenIdle` (`app/testHook.ts:110`) waits for every observed query under
  `['listings', 'active']` to have ended, in success or in error: today it waits for a
  success, which a failed load never gives, and the specs of a failed load wait on it too.
- `loadedRows(rows, kept)` (`domain/marks.ts`), a pure function with its test, replaces
  `[...rows, ...kept]` (`AppShell.tsx:349-356`): no id twice. With a call of
  `useMarkedListings` per mode `kept` holds no listing of the other mode, so there is none to
  leave out.
- **A mode with no listing at all** is loaded like any other and says so: the count is `0
  active listings`, `There are no listings for sale yet.` is in the place of the rows (the
  table has no header row then) and in the two live regions, the map has no marker and keeps
  its camera, the sliders have no track (nothing to measure) and their two fields still take a
  figure. No filter hides anything there, so there is no `Clear filters` in the place of the
  rows. Its views Favourites, With a note and Discarded say that the view is empty
  (`noneInView`), and `Clear filters` leads from them to the empty mode. A type that is not loaded
  yet (apartments for sale, today) is a filter that finds nothing: the usual text, with `Clear
  filters`.

### 5.2 URL and state

| Key | Values | Notes |
|---|---|---|
| `op` (C) | `rent` (default, left out of the address), `sale` | a change pushes a history entry: Back returns to the other mode |
| `type` (B) | `apartment`, `house`; absent is both | a filter like the others: `urlState.ts`, `applyFilters`, `activeGroups`, `clearGroup`, a chip label, a `Choice` in `FilterBar` and in `FilterSheet` |

- `op` and `type` are fields of the memoized `filters` object (`urlState.ts:167-175`). So
  `SidePanel` (its guard `was.filters !== filters`) and `useStartAtTop` see another list with
  no code of their own. `<Listings>` gets no `key`: a remount would drop the message of a
  write that fails during the change, and the map's camera.
- `op` is read from `useUrlState()` and written only by `setMode`. The type `Filters` has none
  (the memoized object carries it only so that its identity changes with the mode), so neither
  `setFilters` (`Partial<Filters>`) nor `NO_FILTERS` can change it, and `Clear filters`
  (`clearFilters` is `setFilters(NO_FILTERS)`) keeps the mode. It is no group of
  `activeGroups` and has no chip. `type` is a filter like the others and is cleared with them.
- `setMode(op)` sets, in one update: `op`; `pmin`, `pmax`, `ppmin`, `ppmax` to null (a rent
  and a sale are two orders of magnitude apart: a range of one matches nothing in the other);
  `furn` to null; `id`, `loc` and `p` to null. It sets `panelEntryPushed = false`. The card
  of a tapped marker (`tapped`) goes with any change of the mode, Back and Forward too, which
  run nothing of `setMode`: an effect of `ListingsView` clears it. Where a rent and a sale
  share a place it would turn into the card of a listing nobody tapped. The hover and the row
  the keyboard returns to (`activeRowId`) need nothing: no row of one mode has an id of the
  other. A zone being drawn goes on: it is of the map, as the `zone` it
  becomes, and ending it would move the focus to `Draw zone` (`ZoneControls.tsx:33-39`),
  away from the selector. It keeps `v`, `q`, `beds`, `baths`, `amin`, `amax`, `dmin`,
  `dmax`, `type`, `fresh`, `mine`, `outl`, `zone`, `sort` and the big map's camera (the small map of
  the table view frames the matching listings of the new mode when they arrive, as after
  any change of them: `DockCamera`, amendment 20).
- The focus stays on the selector when the change closes an open listing. `SidePanel` places
  the focus on a row or on the count whenever what it shows returns to the results
  (`features/detail/SidePanel.tsx:179-213`); that branch returns first when
  `document.activeElement` is inside `[data-mode-selector]`: the control that had the focus is
  still there. Nothing else in the effect changes.
- An address copied from the app carries its `op` next to its `id`, so it opens in its mode.
  An `id` that is not among the mode's listings, once those and its kept listings are there
  (5.1), is treated as an unknown id is today.

### 5.3 The screen

**Mode selector (C).** On the header band next to the name: a single `ToggleGroup` (a
`radiogroup` of `Rent` and `Sale`, named `Rent or sale`, since `View` is the name of the Map
and Table one, `en.ts:34`; a click on the chosen one reports `''` and is ignored), with
`data-mode-selector` (5.2). It should fit the phone's band at 44 px (about 330 of 358 px, an
estimate from the widths of today's band): `phone.spec.ts` checks that the band keeps its
height.

**Type filter (B).** A `Choice` named Type: Any, Apartment, House (`?type=`). A house carries
the tag `House` (`Badge variant="outline"`) in the row, the popup, the phone's card, the panel
and the title cell of the table. That cell shows from 1280 px, as its other tags do (amendment
20): in a narrower window no row of the table says the type, and the filter and the open
listing do. New leaves the cell below 1360 px, where two tags do not fit and the Listed column
says it already.

**Pictures (A).** `Api.pictureUrl(id, size)` is the only place that builds an address: the real
`Api` returns `https://http2.mlstatic.com/D_NQ_NP_<id>-V.webp` for `small` (rows, popup, card)
and `…/D_NQ_NP_2X_<id>-O.webp` for `large` (the gallery), and null for an id that does not match
the pattern; the mock returns its inline SVG, and null for such an id too, so the specs make no
request and see a wrong id. `CoverImage` is an
`img` with `loading="lazy"`, `referrerPolicy="no-referrer"` and today's muted box behind it.
`data/coverUrls.tsx`, `CoverUrlsProvider`, `Api.signCoverUrls` and `clearCoverUrls`
(`AuthProvider.tsx:66`) go; for this one release the app removes the `localStorage` keys that
start with `pi:cover-urls:v1:` when it starts.

**The gallery (A)**, `features/detail/Gallery.tsx`, where the panel has its
cover today (`DetailPanel.tsx:137-141`), in the box the panel makes anew for each listing:

- What it shows: `galleryIds(cover_id, picture_ids)` = the card's cover first, then the page's
  ids without it. The page is asked for only when `page_read_at` is set, and again when that
  changes; until it answers, and
  for a page not read, the gallery is the cover alone, with no buttons and no counter. When the
  request fails, the line of the buttons says "The rest of this listing could not be loaded."
  with a `Retry`, which keeps its place and the focus while it asks.
- A strip that scrolls sideways in a box of its own: `flex snap-x snap-mandatory
  overflow-x-auto overscroll-x-contain` (the last so a swipe on the first picture is not
  taken as Back). Every slide is a 4:3 box with the muted background from the first paint, so
  nothing under it moves when a picture arrives; the panel keeps the room of its scrollbar from
  the start (`scrollbar-gutter`), since one that came with the specifications would narrow the
  slides. The picture in sight stays when the strip gets another width (a phone that is turned,
  a window that becomes a phone's): the strip's place is counted in pixels, and left alone the
  browser shows another one from about the eighth picture on. Only the slide shown and its two neighbours
  hold an `img` (three requests of 50 to 154 KB when a listing opens, not thirty).
- Under the strip, drawn always and not on hover (in a low window the panel is scrolled to
  reach them, as the rest of a tall picture is): `Previous picture`, a counter `3 / 27` (`tabular-nums`, a
  polite live region), `Next picture`. At an end the button is `aria-disabled` and ignores the
  click.
- Keyboard: the strip is in the Tab order; with the focus on it Left and Right move one
  picture, Home and End go to the first and the last, and the key goes no further. Opening a
  listing places the focus as today; the gallery never takes it.
- Phone: a swipe moves one picture (the strip scrolls inside the panel; the page still never
  scrolls); the two buttons are 44 px.
- Moves are smooth unless `animationMs()` is 0.
- A slide's picture is drawn whole (`object-contain`) on the muted box. One that fails to load
  shows the muted box with `Picture not available`. One that no longer exists does not fail:
  the picture server redirects it to the portal's own "not available" drawing (grey outlines
  on white, no words), and that is shown as it comes. It is not told apart by its size, a
  square of the size asked for, because a real square picture has the same. If it ever has to
  be told apart: the picture's resource-timing entry shows the redirect (the server sends
  `Timing-Allow-Origin: *`).

**A sale's price (C).** In pesos, as a rent's (the owner's decision 3): `$456.141.950`, and
in the small type the price as published when that is in UF or dollars, `UF 11.165,00`, which
is what `displayPrice` gives today as `original`. Nearly every sale is published in UF (190
of 191 cards); one published in pesos has no small type, as a rent has none today. No
`per month`, no fee lines, no `rent only`: the parts of a price follow the row's `operation`.
Per m² in pesos (`$2.549.703/m²`). The pesos of a sale published in UF move a little every day
with the UF, which is why its UF stays next to them; the price-change figures compare the
published prices at the day's rate, so that daily move is never taken for a change. The
longest price (`$4.561.419.500 UF 110.000,00`, about 210 px) must fit the 228 px a row has:
checked in the specs of C. A sale's specifications keep "Gastos comunes" as the page states
it: no price of the app holds it, so that list is the only place that says it. The phone's
card, narrower than a row, has the price per m² of a sale on a line of its own: `$5.068.244/m²`
does not fit next to the rest, and was cut on a phone 360 px wide. The popup of the map keeps
it on one line and is 240 px wide instead of 224: one line more did not fit in the small map of
a window under some 690 px high, which cut the title.

**Fees not read (B).** A rent with no fee whose page was not read (`page_read_at` is null)
says `fees unread` in the small type, where one that was read says `rent only`. The panel says
it in full: "Common expenses not read: the price is the rent alone." (`noFeeRead`), or "No
common expenses added: ..." (`noFeeAdded`), which is also true of a page that states a fee
the view does not count.

**A house (B).** In `Facts`, `Built area` and `Land` in the place of `Useful area` and `Total
area`. `Land` is the text of the page's "Superficie total" as stated ("425 m²"), else the
card's total area, else `—`. `Built area` is `area_m2`, and the price per m² is on that or
absent. The land is text and nothing is computed from it: what a seller
states there is not always a land (one page read states a total of 255 m² and a built area of
580 m²).

**Specifications (A).** Under the facts, the button of the other listings at the location and
the note of an open listing whose page was read (they come after the rest, some 1,400 px for 44
of them: above the note they would push it off the screen while it is being typed), the page's
pairs as a plain two-column list, as stated (in Spanish, like the titles), without "Gastos
comunes" when that fee is in the price shown above (B; a fee that does not count stays in the
list, the only place that says it). They are drawn as text (React's own escaping, never
as HTML): a page's names and texts are written by whoever published it. They are what the 11.6
hours of the load bring besides
the pictures: parking, storage room, floor, orientation.

**A project (B).** `is_project` says that the card gives ranges ("1 a 2 baños"): the tag
`Project`, `from` before its price (in the label under its marker too), and no price-change
figure (its price is the lowest of
its units, so a change is not one home's; milestone 16's price history leaves projects out
for the same reason). Every such card is a project; not every project has one. Of four
project pages read, two belong to cards with single figures: those show as any listing, with
one unit's price. Step 11 counts them among the read pages (a project's page has no
publication date and three or four specifications), and whether they get a tag of their own
is decided there.

### 5.4 Rules per mode (C)

| | Rent | Sale |
|---|---|---|
| Price shown | `total_clp` in pesos with its parts small (`UF 45,00 + $166.000`, `rent only`, `fees unread`) | `total_clp` in pesos (a sale's total is its price), the published UF small (`UF 11.165,00`) |
| Price per m² | `total_clp_per_m2`, pesos | the same column, pesos |
| `pmin`, `pmax` | pesos on `total_clp`, step 50,000 | pesos on `total_clp`, step 10,000,000 |
| `ppmin`, `ppmax` | pesos on `total_clp_per_m2`, step 500 | pesos on `total_clp_per_m2`, step 50,000 |
| Ends of the sliders | measured on the listed listings of the mode, as today | the same |
| Order (`sort`) | today's keys | the same keys |
| Outliers (judged on `price_uf`, as today) | today's: above UF 1,000; per m² above 3 or below 0.05; area; rooms | area and rooms as for a rent, and no price limit yet: those come from the percentiles of step 11 with the apartments loaded. No guessed limit is ever live |
| Furnished filter | yes | not shown |
| Furnished column of the table | yes | left out (`furnished` is `NULL` for every sale) |
| Words | `Price per month`, `per month`, `rent only`, `fees unread`, the notes that name the rent and the common expenses | `Price`, and none of the others |

Both modes show pesos through the same formatters and read the same columns (the owner's
decision 3), so no place that formats a price changes: `formatClp`, `formatPerM2` and
`formatCompactPrice` (`AppShell.tsx:326`, `$456,1M` for a sale) take a sale's figures as they
are. Nor is there a module of the modes: the steps of the two price ranges are a pair per
range (`RANGES`, `domain/filters.ts`), the price checks of `domain/quality.ts` ask whether the
row is a rent, and the words are a pair each in `i18n/en.ts` (`priceTitle`, the texts of the
loading, of an empty view and of an empty mode); the notes of the two price ranges are a rent's
alone, and the bar and the sheet leave them out for a sale. The steps: 1% of
the houses for sale are under $339 million and 1% over $3,738 million, so 10 million is 340
stops between the ends of the slider (a rent has some 150); per m², $1.71 to $8.17 million in
130 stops of 50,000. What a price is made of follows the row and not the mode:
`displayPrice` and `PriceText` read the row's `operation`, so a sale never says `rent only` or
`fees unread` (`madeOf` in `PriceText.tsx`) nor `noFeeAdded` or `noFeeRead` (`DetailPanel.tsx`):
`rent` and `fee` of `displayPrice` are null for a sale, and `feeUnread` false. Display strings stay
in `lib/format.ts`. The app's name is `Properties` (decision 8): one name in `index.html:8`,
`en.ts:21, 22, 205-206` and `user-state.spec.ts:402`.

### 5.5 Marks across modes

`user_listing_state` does not change; an id belongs to one kind. `MarksProvider` stays the one
reader, mounted across a change of mode, so a write on its way ends as today, with its message.
The views of `mine` filter the listings of the mode on screen: "Favourites" in rent mode are
the rent favourites. Export writes every mark: when it is pressed it reads by id all the marked
listings (`fetchListingsByIds`, chunks of 200, no kind in that one request; the app may hold one
mode alone, and one way to get a row is simpler than two), and `MARKS_CSV_HEADER` gets
`operation` and `property_type`. A listing the database no longer has leaves its cells empty.
If the reading fails nothing is saved, and a message says so, without a connection too
(`networkMode: 'always'`: left to wait for one, the file would be saved later by itself; and
`.retry(false)`, since supabase-js asks again for seven seconds). The file is
`properties-marks-<date>.csv`.

### 5.6 Mock mode

- A: `cover_id` is drawn where `cover_path` is drawn today (`generate.ts:245`, the last draw
  of a row), so no other value moves. `fetchListingPage` gives 3 to 30 ids and a few pairs
  from a seed of its own; the 20 ended rows have no page.
- B: a seed of its own turns some existing rent rows into houses (no row added, so 1,180 at
  1,132 stays) and marks a few as projects; "not read" is drawn only among those houses. The
  whole suite runs right after that commit and before any other change, because a spec may name
  a row by position or title. As built: 116 active houses, each alone at its location, 4 of
  them not read, and 10 projects, all apartments; the houses lost the total area of their
  card, and MOCK000560 also got the price and the area of the largest house.
- C: `generateSales()`, 600 rows with ids `SALE100001…`, a seed and coordinates of their own,
  188 of them not read and half of them houses. The rent rows are not touched. The first twelve
  are the apartments of one building, and five have a figure the specs name: SALE100021 the
  longest price, SALE100022 one published in pesos, SALE100023 one not read, SALE100024 the only
  outlier (by its area), SALE100025 a project. SALE100023 is where MOCK000061 is, the one place
  with a listing of each mode. `generate.test.ts` pins sales next to its four rents.
  `__test.failNextListings()` makes the next reading of the listings fail, and the one more try a
  failed reading gets (`queryClient.ts:10-11`), as `failNextRead()` does for the marks: the specs
  of a failed load need it. A kind that is not loaded is the session's key `pi:mock-empty-kinds`, a
  JSON list such as `["sale-apartment"]`, read once as the page loads.

### 5.7 Tests, and the check on real data

- Unit: `gallery.test.ts` (`galleryIds`), the type filter and the per-mode ranges in
  `filters.test.ts`, a sale's price in `price.test.ts` and `PriceText.test.ts`, its outliers in
  `quality.test.ts`, the `op` key in `urlState.test.ts` (what `setMode` clears and keeps is
  in `modes.spec.ts`), `loadedRows` and the CSV in `marks.test.ts`, the two requests in
  `supabaseApi.test.ts`.
- `gallery.spec.ts` (A): keys, buttons, counter, at most three `img`, the focus, a new width, a
  page that fails, a listing without any picture; on the phone a swipe (`drag`) and the 44 px.
- `filters.spec.ts`, `list.spec.ts`, `table.spec.ts` (B): the type filter; the 81 px of a row
  and the 1150 px of the table on a `fees unread` row with a three-digit UF rent, also at the
  228 px a row has next to a Windows scrollbar (the column's 420 px less its border, the
  scrollbar's 15, the row's padding of 32, the cover and its gap, 92, and the 52 kept for
  the buttons). The suite's browser draws no scrollbar (Playwright starts it with
  `--hide-scrollbars`) and the column is 420 px in any window, so the spec makes that width
  itself: a style of its own takes a scrollbar's 15 px off the rows, and it asserts the
  228 px of the price line before it measures the row.
- `modes.spec.ts` (C): a change keeps the view and, in the map view, the camera, resets the
  four price keys, Back returns; a row keeps its 81 px and the table its width at the
  longest sale price; the focus stays on the selector; the loading text, on the phone's
  button too, with no count of 0 in sight or in the live region; a mode that is not in
  memory reached with Back (a
  listing open in rent, the change to sale, a reload, Back): the loading text and no panel,
  then the listing opens with the focus in its panel, and in the table view the table is on
  its page with its row in sight (a row far down its page: the entry already holds `p`, so
  the row in sight is what fails without the gate); the same with a favourite the portal
  dropped (MOCK000071), which never says `not among the active listings` (watched from the
  page with a `MutationObserver`, as `user-state.spec.ts:796` does: shown before its kept
  listings answered, the panel would say so for one request of 150 ms), and never says it
  with no reload in between either (MOCK000071 open in rent, the change to sale, a sale
  row starred, Back: tried once with one `useMarkedListings` whose key changes with the
  mode, which fails it); a failed load (`failNextListings`, 5.6, set after the reload,
  whose own load would use it up) with the error's text and `Retry` in the place of the
  rows and the error in the live region, and in `phone.spec.ts` both on the button under
  the map, where a tap retries; on a computer the heading keeps the focus through the
  failure (a listing open in rent, the change to sale, Back, a reload, `failNextListings`,
  Forward: the panel closes over no rows, which gives the heading the focus), and `Retry`
  pressed with the keyboard leaves the focus on the heading (`data-results-count`, on an
  entry without `id`, where no panel takes it); a zone being drawn goes on through a
  change, with the focus still on the selector; a note half typed whose save fails during
  the change still says so; the export with
  both kinds (`user-state.spec.ts:402, :406-410` change: the file's name and the header
  line with its rows).
- Before push C, on the real data: `npm run build`, then `npm run preview -- --host`, opened
  from the phone at the PC's address on port 4173 (and stopped before the next `npm run e2e`,
  which would reuse it): the sale load in seconds, typing in the search box, a mark, the map
  at 15,502 listings. **How it was done on 2026-12-14**, the owner being abroad and the
  apartments not loaded: the rows the view gives were read once (read-only) into files outside
  the repository, a small server on the PC answered the app's own requests from them, each 300
  ms late, and the build of the app ran against it. With the 4,752 real houses: none dropped by
  the app's checks, 4,718 shown and 34 outliers hidden, 2.2 s to load, every action answered at
  once. With 15,502 rows made from them: 5.9 s to load; on a PC slowed down four times, 12 s and
  about a second for a letter typed in the search. Half of that second was the folding of every
  title at every letter: each title is folded once now (the first remedy below). The other
  remedy and the two chains are there if the owner's phone asks for them once the apartments
  are loaded. If the load takes over 8 s: two chains by type (5.1). If typing lags:
  fold each title once per load, then `useDeferredValue` on the text. If the map or the
  phone's memory does not hold 15,502 listings, push C waits: the named way out is a sale
  mode that loads one type at a time, a change of 5.1 and 5.2 the owner decides then. A page
  served over plain http from an address that is not `localhost` is not
  a secure context for the browser, and whether the sign-in works there was not tried. If it
  does not: the same check on the PC with the emulated phone against the real data, and on
  the real phone right after push C, with "promote B" as the undo.

Cut, because the owner did not ask and they cost hours: a large view of a picture over the
whole screen, `srcSet`, a filter for projects, counts next to the types, a line that counts
unread pages, a "last synced" line per kind, a message with a button for an `id` of the other
mode, "N more favourites are for sale", a sale's stated fee next to its price (it
stays among the specifications, 5.3), the land as a number.

## 6. Budget

### 6.1 Through the proxy (the job only)

| | Pages a day | MB a day | GB a month |
|---|---|---|---|
| Search pages, four kinds (32 KB each) | 225 to 250 | 7.2 to 8.0 | 0.22 to 0.24 |
| Pages (124 to 222 KB each), at the cap | 100 | 12.4 to 22.2 | 0.37 to 0.67 |
| **The cap this design chooses** | | **20 to 30** | **0.9 at most** |
| Today, one kind (about 30 search pages, 25 to 78 pages) | | 4.1 to 18.3 | 0.12 to 0.55 |
| If decision 2 raises the cap to 200 | | 32 to 52 | 0.96 to 1.57 |
| The first load | 0 | 0 | 0 |

The table counts one attempt per page. The proxy carries every attempt, and the stops of one
run (2.8) count them: at most 500 × 32 KB + 300 × 222 KB = 83 MB in one run, and far less in
practice, since an attempt that fails rarely brings a whole page. Twice that at most, 165 MB
and 200 pages, on a day when the net of 2.12 runs again after a morning that reached the stop
of the search. What the
cap does not read waits, rents first, and is read from the PC for nothing: with 30 to 92 new
rents a day, 100 leaves 8 to 70 pages for new sales, and how many sales are new a day is not
known (0.5% of 15,502 would be 78, 1% would be 155). What a GB costs on the owner's plan, and
how many are included, is not known either: decision 2.

These are bytes on the wire (gzip). The proxy tunnels HTTPS and should count those; unpacked,
a search page is 9 times larger and a page 4 to 6 times. Checked at step 0, before anything is
built on it: one day's use on the proxy's dashboard against that day's log (about 30 search
pages × 32 KB plus its pages × 188 KB). If the dashboard shows several times that, every figure
of this table is multiplied by the same factor and decision 2 is taken again before step 9.

### 6.2 Minutes of the job, against 120

| Part | Minutes |
|---|---|
| Checkout, Python and `pip install` (27 to 40 s in the three runs of section 0; whether pip's cache was warm in them is in their logs) | 1 to 2 |
| Search: 225 to 250 pages × (1 s pause + about 2 s) | 11 to 12.5 |
| Rates and zoning blocks | 1 to 2 |
| Pages: 100 × 2.3 to 5 s (2.34 s from the PC, its 1 s pause included; 2.5 to 2.8 s through the proxy with the cover stored too, section 0) | 4 to 8.5 |
| **A normal morning** | **17 to 25** (21 to 33 at a cap of 200) |

A morning on which the rates source does not answer adds up to 102 s (three attempts of 15 s
for each currency) and stores no rate: the views go on with the newest one stored, and the
run stays green until that is more than seven days old (`exchange_rates.py`). No rate was
stored on 2026-12-07 (section 0); why is in that run's log.

A bad morning (many attempts per address): the pages step ends 90 minutes after the start, and
if GitHub cancels the job at 120 everything done stays, since each kind's sync and each page
is its own transaction; a search still running then leaves nothing of its kind written. 17
to 25 minutes a day are 510 to 750 GitHub minutes a month, and 30 to 60 more with the second
schedule of 2.12, whose run installs Python before it finds nothing left to do.

### 6.3 Database, against 500 MB

| | Rows × size | MB |
|---|---|---|
| Today | | 31 |
| New listings | 15,852 × 980 B | 15.5 |
| Their first versions | 15,852 × 540 B | 8.6 |
| `property_pages` (about 25 ids and 45 pairs a row: 37 B an id and 1.6 KB of pairs, measured on the two pages of section 0, before the database compresses a row) | 17,864 × 2.6 KB | 46 |
| **After the load** | | **about 100, 20%** |
| Each month after, if 1% of the sales are new a day | 155 × 30 × 4.1 KB | 19 |

Ended listings stay (decision 7), and every change of a listing's content adds a version of
540 B, at a rate for sales that step 11 measures. Storage: the bucket's 2,331 covers, about
254 MB of 1 GB, stop growing at step 5 and go at step 15.

### 6.4 Egress of Supabase, against 5 GB a month

| | A day | A month |
|---|---|---|
| The app: 2 sale loads and 4 rent loads, as sent | 2 × 2.3 + 4 × 0.35 = 6.0 MB | 0.18 GB |
| The same if nothing were compressed (the ceiling) | 2 × 16 + 4 × 2.5 = 42 MB | 1.26 GB |
| The job's own reads (the zoning blocks, each run) | about 10 MB | 0.3 GB |
| Pictures | none: they were Supabase's until bundle A | 0 |
| **Total** | | **about 0.5 GB; 1.6 GB at the ceiling** |

Vercel serves the bundle only; no picture passes through it.

## 7. Risks, and what is checked first to retire each

| # | Risk | Checked first by | If the check fails |
|---|---|---|---|
| 1 | The picture server stops answering another site, or changes its addresses | Today it answers a browser on another site (section 0: six of six, no referrer). Bundle A runs on real data since 2026-12-13 | Pictures become muted boxes and nothing else breaks. No cover is stored since 2026-12-13 (decision 5): the way back is a pipeline change that stores covers again |
| 2 | The portal blocks the home connection during the load | 20 pages of a kind before its first batch; one batch a day at first | Section 4: a pause, another connection, the proxy only by decision |
| 3 | The search misses listings: the first page hides some at some hours (measured: of the results 2 to 101, today's paging missed 5 rent apartments and 8 sale apartments at 10:00; at 11:35 the rent search missed none and the furnished rent search 5, and the sale search was not read again), a total says "complete" when it is not, or the rule calls a whole search short | The paging of 2.3 was read whole for rent apartments (section 0: 2,003 seen of 2,009 declared). The dry run of each kind logs every page's total, `seen` against `declared`, and per area what only its first page gave, before anything is written | A rule that calls a whole search short is corrected before the first search (section 4). Listings that still end and come back the day after (the log's "reappeared" count against the baseline of step 0), the first result of an area among them (2.3): a listing is ended only once two runs in a row missed it. Only-wrapped ids above 1% of a kind: they stay seen and unwritten, and that kind's first search waits until a probe shows where their plain cards are (a request the owner allows) |
| 4 | The new code computes another hash (2,012 false versions) | The pinned hash in `tests/`; the dry run of step 4 names every differing id; the real run from the PC | Not pushed |
| 5 | Old pipeline code runs once another kind is stored | `--write-checks` after 011 shows the insert of the workflow's script failing. The old reader as a command (a checkout of before push A) inserts no row of `property_data`, so 011 does not stop it: only the rule of section 3 and the conventions holds it (1.4) | 011 is not right: no other kind is loaded |
| 6 | `all_listings_v` is slow for a signed-in user | At today's size it is faster than `listings_v` (1.3: 41 ms against 66 for the first 1,000 rows, as owner). The timing of `verify_db.py` at step 1 and again at full size in step 11: the first request of a mode, with its count, under 2 s | The partial index of 1.1 |
| 7 | The browser at 15,502 rows: the load of 16 requests, every key in the search box, the map, a phone's memory | The check of 5.7 on real data, before push C: the whole sale load under 8 s on the phone, typing, a mark, the map | For the load, two chains by type (5.1); for typing, the two remedies of 5.7; for the map or the memory, push C waits and the owner decides on a sale mode that loads one type at a time |
| 8 | The job passes 120 minutes | The first morning with four kinds takes under 30 | The stops of 2.8 bound the requests, not the time: a job cancelled at 120 minutes keeps what it committed (6.2), and the workflow line then names fewer kinds with `--kinds` |
| 9 | The proxy's bill | The dashboard after the first four-kind morning: under 35 MB that day | Decision 2 |
| 10 | More new sales a day than the cap reads | Step 11: new and ended per kind over a week | The PC reads what waits; decision 2 |
| 11 | Many sales at one coordinate (a project sold unit by unit) outgrow the popup's list (18 today) | Step 11: the largest count per coordinate | The popup shows its first ones and "and N more"; the building's panel lists all |
| 12 | The 2% floor of the fee band leaves out real fees of houses (one read: $50,000, 1.7% of the median house rent) | The reader's line for houses at step 7. Read on 2026-12-13: of 354 houses 29 have a fee that counts; 201 state "0 CLP" and 2 "0 UF"; 13 state $10,000 to $78,000, under 2% of their rent; 6 state $1 to $100; 103 state none | The app now shows such a fee among the specifications (5.3). A migration with a lower floor for houses, by decision: 13 prices would grow by less than 2% |
| 13 | Projects: a price "from", ranges, no date on their page | Step 11: their share per kind | They are tagged; a filter for them is a later decision |
| 14 | A new mock row or field moves a listing a spec names | The whole suite right after each seed commit | The seed changes, not the spec |
| 15 | The database fills with ended sales | Step 11 and a month of figures | Decision 7 |
| 16 | The proxy rule of 2.2 leaves the job without the proxy | The first job after step 2 logs "through the proxy" | Revert that commit |
| 17 | A row of 81 px grows on Windows, where a scrollbar leaves 228 px | The checks of 5.7 at that width | A shorter text |
| 18 | A content security policy added later blocks the pictures | None is set today (`web/vercel.json`); the rule goes into the conventions | `img-src` names `http2.mlstatic.com` |
| 19 | Through the proxy a page needs so many attempts that a normal morning reaches the stops of 2.8 | Step 0: the attempts per answer in three of the job's logs | The two constants of 2.8 are set from those logs before step 5 |
| 20 | The scheduled job starts 15 to 17 hours late, or not at all (seen to start on four days by 2026-12-13, 2.12) | The mornings from 2026-12-08: `search_runs` has a row near 06:10 that the owner did not start, and the Actions page shows the event `schedule` | A start from outside GitHub (2.12, decision 10). On a day without a run the owner starts it by hand, and no step waits for it |

**What step 11 measures** (read-only, with the sales loaded): the percentiles 0.5, 1, 50, 99
and 99.5 of `price_uf` and `price_uf_per_m2` per type (the outlier limits of 5.4) and of
`total_clp` and `total_clp_per_m2` (the steps of the two price ranges); the timings of risk 6;
the largest count per coordinate; the share of projects, and among the read pages those of
projects whose card gives single figures (5.3);
the size of the database and of each table; new and ended listings per kind per day; ids that
came only wrapped; covers changed per day.

**Measured on the houses for sale on 2026-12-13** (4,752 listed, 1,845 pages read): percentiles
0.5, 1, 50, 99 and 99.5 of `price_uf` 6,019, 8,159, 20,900, 90,009 and 120,000 (from 843, a
wrong one, to 205,000), and of `price_uf_per_m2` 30.4, 41.1, 100, 196.6 and 208.7 (from 1.0 to
773). In pesos, 1% and 99%: 339 and 3,738 million; per m² 1.71 and 8.17 million. 67 are
published in pesos, 5 are projects, 17 have no area, `furnished` is null in all. 4,109
coordinates, 13 listings at most in one (risk 11 does not show in the houses). The first 1,000
rows of the view 0.18 s and their count 0.19 s, as owner (risk 6: no index is needed at this
size). The area and the rooms call 34 of them outliers. The price limits of a rent would call
every one of them an outlier; a sale has none until these figures are there for both types.

## 8. Decisions

**Decided by the owner on 2026-12-07.**

- **3. A sale's price: pesos first,** as a rent's, with the published UF in the small type
  (5.3, 5.4). The filters, the order and the price per m² are in pesos in both modes.
- **5. The stored covers are deleted.** First put as four weeks after step 5; the owner brought it
  forward, and the 2,855 files (293 MB) were deleted on 2026-12-13, after 224 covers of 224 asked
  for, 160 of them of ended listings, were found on the portal's server and the live bundle was
  seen to read none of the stored ones. There is no stored picture to fall back on.
  `property_pictures` keeps the ids (they are the ones of `cover_id`), and goes with the
  empty bucket in steps 14 and 15. A bundle from before A, promoted again, shows no cover.
- **8. The app's name is `Properties`.**
- **The proxy is the job's only** (2.2). Nothing run from the PC uses it.
- **1. Milestones 12 and 13 went to `main` first** ("Sube los commits y haz los push
  necesarios"): pushed on 2026-12-07, so every later push carries only this milestone.
- **9. The job's hour is 06:07** (`7 9 * * *`), pushed with them. Whether the schedule starts
  at all is decision 10.

**Open.** Each has a default, which is what gets built unless the owner says otherwise.

2. **The proxy: how much a day.** (a) 100 pages a run: about 0.9 GB a month at most, at one
   attempt a page and one run a day (today 0.12 to 0.55); new sales above the cap wait for a
   batch from the PC. (b) 200 a run: 1.6 GB.
   (c) Sale pages never through the proxy: a cap near today's use and a weekly batch from the
   PC. Default: (a), and the choice again at step 13 with a week of the "waiting" figure. A
   busy day of rents needs about 92 pages, so 100 keeps them whole. Still needed from the
   owner before step 9: what a GB costs on the plan, how many are included, and the amount a
   month that is not to be passed.
4. **A stored listing that turns up in the search of another kind** (a house republished as an
   apartment). (a) The sync moves it and the run ends red that day, so the owner reads the
   line. (b) It moves it and stays green. (c) It never moves it: it ends under its old kind
   and stays unseen under the new one. Default: (a). It should be rare (no id was shared
   between the searches), and a red morning is the only notice the owner gets.
6. **Galleries whose cover changed.** About 0.67% of covers change a day; read again, that
   would be about 120 pages a day, 15 to 26 MB, 0.45 to 0.79 GB a month through the proxy.
   (a) Not read again; the app shows the new cover first and the stored gallery; the log counts
   them. (b) From the PC, by hand, when the count is large. (c) Inside the cap, 30 a day (3.8
   to 6.6 MB). Default: (a), and the choice again with a month of that count.
7. **Ended listings.** They are kept for good today. With sales the database may grow about
   19 MB a month, more than half of it the galleries and specifications of ended listings.
   (a) Keep all; decide with a month of figures. (b) A rule now: 30 days after a listing ended
   its row of `property_pages` is deleted, unless it carries a mark. Default: (a): at 100 MB
   of 500 nothing presses, and (b) deletes on a guess of the turnover.
10. **The schedule** (2.12: by 2026-12-13 it starts every night, 15 to 17 hours late, which leaves
    (a) in force). As it was put on 2026-12-07: (a) Three mornings at the new hour are
    watched, the first on 2026-12-08 (five runs by 2026-12-07, none started by the
    schedule: 2.12). If none starts: (b) the start from outside GitHub, a `pg_cron`
    job in Supabase with a token for this repository's Actions, specified and approved on
    its own, or (c) the owner goes on starting the run by hand. Default: (a), and then (b)
    with the owner's yes. It holds up no step: a day's first run does the same whoever starts
    it, and until this is settled the owner starts the morning's run by hand, from `main`,
    on a day the Actions page shows none.

## 9. Milestones

Hours are estimates from the pace of milestones 12 and 13, their rounds of review included.
"PC" is time the owner's computer runs by itself.

| # | Milestone | Concrete check | Owner action | Hours: build / owner / PC |
|---|---|---|---|---|
| 13.1 | Pictures from the portal, the whole gallery and the specifications, for today's listings: migration 010 (`operation`, `property_type`, `cover_id`, `listing_kinds`, `property_pages`, `all_listings_v`), `kinds.py`, the proxy rule, the page reader as a command, `CoverImage`, `Gallery`, signing removed | `gallery` spec passes; `verify_db.py` passes and 010 proved `listings_v` unchanged; the next job is green and logs "through the proxy"; after the batch every listing whose page was read shows its whole gallery and the batch's last line says 0 waiting, and the network panel shows no request to Supabase Storage | Apply 010; approve push A; run the batch of 2,012 pages; open three listings on the computer and on the phone | 10 to 15 / 2 / 1.3 |
| 13.2 | The pipeline by kind, doing today's job: `search_kind`, the sync per kind, `fetch_data.py --kinds --max-pages --dry-run`, the reader as the daily step, no picture stored, `tests/`; migration 011 | `python -m unittest discover -s tests` passes; the dry run shows no id whose hash differs while its content is equal; the next job is green in under 15 minutes and logs the line of `rent-apartment`; `--write-checks` shows the old insert failing | Approve the dry run and the real run from the PC; approve the push; apply 011 | 7 to 11 / 1.5 / 0.2 |
| 13.3 | Houses for rent: loaded from the PC; the type filter, the House tag, the land, the Project tag, `fees unread` | `verify_db.py`: about 350 `rent/house` listed and 0 waiting; the job syncs two kinds; the specs of 5.7 for B pass; with Type set to House and outliers shown, the app's count equals `select count(*) from property_data where operation = 'rent' and property_type = 'house' and delisted_at is null` | Run the five commands; approve push B; filter by House and open one | 4 to 7 / 1 / 0.4 |
| 13.4 | Sales loaded and measured: two first searches, the pages in eight batches, the measurements of section 7 | `verify_db.py`: about 4,817 and 10,685 listed, 0 waiting; the job with four kinds takes under 30 minutes and the proxy's dashboard shows under 35 MB that day; the measured limits, steps and timings are written into the design | Approve the dry run; run the commands of section 4 over four days; read the proxy's dashboard once | 2 to 4 / 2.5 / 10.5 |
| 13.5 | Sale mode: the selector, loading per mode, a sale's price, the rules per mode, marks and export across modes; the cap decided | `modes` spec passes; in sale mode with outliers shown the count equals the SQL count of listed sales; the UF in the small type of one sale is the price the portal publishes; the check on the phone against the real data | Approve push C; change mode, mark a sale, export; decide the cap | 6 to 10 / 1 / 0.5 |
| 13.6 | Stored pictures retired: migrations 012 and 013, the bucket, the storage secrets | `verify_db.py` passes with no storage policy and no `property_pictures`; the job is green; the app shows every picture | Say yes to the deletion; apply 012 and later 013; empty the bucket | 1 to 2 / 0.5 / 0 |

In all: 30 to 49 hours of building, about 8.5 hours of the owner's attention, and about 13
hours of a running PC (11.6 of them the pages). Sale mode in pesos (decision 3) took 4 to 5
hours off 13.5: no second set of formatters, filters and columns.


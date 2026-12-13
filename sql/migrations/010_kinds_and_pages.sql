-- Kinds and pages: what rent and sale, apartments and houses, and pictures loaded from the
-- portal need in the database.
--
-- A listing gets its kind (an operation and a type) and the id of its cover on the portal's
-- picture server. listing_kinds (the kinds that are loaded, with the first day of each) and
-- property_pages (what a listing's own page gave) are created by database.py, before this file
-- runs (scripts/migrate.py creates the missing tables first); here they are opened to signed-in
-- users. listings_v stays what the deployed web app reads, with the rows and the columns it has
-- today, and all_listings_v is the view of every kind.
--
-- Each view is compared with the one in use before it counts: a difference raises, and the
-- whole file is rolled back.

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

create policy "authenticated read" on public.listing_kinds
  for select to authenticated using (true);
create policy "no anonymous sessions" on public.listing_kinds
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

create policy "authenticated read" on public.property_pages
  for select to authenticated using (true);
create policy "no anonymous sessions" on public.property_pages
  as restrictive for all to authenticated
  using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

-- 4. listings_v, for the bundles deployed before this milestone: rent apartments only. The
--    statement is the one of 008, unchanged, with one line added at its end (the "where"). It
--    is made under another name, compared with the view in use, and only then takes its place.
create view public.listings_v_next with (security_invoker = true) as
with h as (
  select hh.property_id, hh.version, hh.price, hh.currency,
         lag(hh.price)    over w as prev_price,
         lag(hh.currency) over w as prev_currency,
         row_number()     over w as rn,
         (case hh.currency
            when 'CLP' then hh.price
            when 'CLF' then hh.price * r.uf_clp
            when 'USD' then hh.price * r.usd_clp end)::numeric as price_clp_now
  from public.property_history hh
  cross join public.current_rates_v r
  window w as (partition by hh.property_id order by hh.version)
),
history_stats as (
  select property_id,
         count(*)::int as version_count,
         (count(*) filter (where rn > 1 and (price is distinct from prev_price
                                             or currency is distinct from prev_currency)))::int
           as price_change_count,
         max(price_clp_now) as max_price_clp
  from h
  group by property_id
),
last_change as (
  select distinct on (property_id)
         property_id, version as price_changed_at, prev_price, prev_currency
  from h
  where rn > 1
    and (price is distinct from prev_price or currency is distinct from prev_currency)
  order by property_id, version desc
)
select
  p.id, p.title, p.url, p.lat, p.lon,
  p.price, p.currency,
  round(n.price_clp) as price_clp,
  case when p.currency = 'CLF' then round(p.price::numeric, 2)
       else round(n.price_clp / r.uf_clp, 2) end as price_uf,
  p.bedrooms, p.bathrooms, p.useful_area_m2, p.total_area_m2,
  n.area_m2,
  round(n.price_clp / n.area_m2) as price_clp_per_m2,
  round(n.price_clp / r.uf_clp / n.area_m2, 3) as price_uf_per_m2,
  p.furnished,
  p.inserted_at as first_seen_at, p.updated_at, p.last_seen_at, p.delisted_at,
  (p.delisted_at is null) as is_active,
  p.published_date_approx,
  n.listed_date,
  n.listed_date_source,
  (n.end_date - n.listed_date)        as days_on_market,      -- NULL when the date is unknown
  (n.end_date - p.inserted_at::date)  as min_days_on_market,  -- lower bound: days we have seen it
  pic.storage_path as cover_path,
  lc.price_changed_at, lc.prev_price, lc.prev_currency,
  round(n.prev_price_clp) as prev_price_clp,
  case when n.prev_price_clp > 0
       then round((n.price_clp - n.prev_price_clp) / n.prev_price_clp * 100, 1) end
    as price_change_pct,
  round(n.max_price_clp) as max_price_clp,
  case when n.max_price_clp > 0
       then round((n.price_clp - n.max_price_clp) / n.max_price_clp * 100, 1) end
    as drop_from_peak_pct,
  coalesce(hs.price_change_count, 0) as price_change_count,
  coalesce(hs.version_count, 0) as version_count,
  f.common_expenses_clp,                                   -- NULL unless the stated fee counts
  round(t.total_clp) as total_clp,                         -- the rent alone when no fee counts
  round(t.total_clp / n.area_m2) as total_clp_per_m2       -- as price_clp_per_m2, on the total
from public.property_data p
cross join public.current_rates_v r
left join last_change   lc on lc.property_id = p.id
left join history_stats hs on hs.property_id = p.id
left join public.property_pictures pic on pic.property_id = p.id and pic.position = 0
cross join lateral (
  select
    (case p.currency
       when 'CLP' then p.price
       when 'CLF' then p.price * r.uf_clp
       when 'USD' then p.price * r.usd_clp end)::numeric as price_clp,
    (case lc.prev_currency
       when 'CLP' then lc.prev_price
       when 'CLF' then lc.prev_price * r.uf_clp
       when 'USD' then lc.prev_price * r.usd_clp end)::numeric as prev_price_clp,
    coalesce(nullif(p.useful_area_m2, 0), nullif(p.total_area_m2, 0))::numeric as area_m2,
    coalesce(p.delisted_at::date, r.today_cl) as end_date,
    -- A listing first seen on the day tracking started has no known listing date.
    case when p.published_date_approx is not null then p.published_date_approx
         when p.inserted_at::date > r.tracking_start_date then p.inserted_at::date
    end as listed_date,
    case when p.published_date_approx is not null then 'published'
         when p.inserted_at::date > r.tracking_start_date then 'first_seen'
         else 'unknown' end as listed_date_source
) m
cross join lateral (
  select m.price_clp, m.prev_price_clp, m.area_m2, m.end_date, m.listed_date, m.listed_date_source,
         greatest(hs.max_price_clp, m.price_clp) as max_price_clp
) n
cross join lateral (
  -- A stated fee counts when it is between 2% and 50% of the rent (the price_clp column), both
  -- ends included; any other is left out here and stays in property_data. The two limits come
  -- from 80 listing pages read on 2026-12-05: the believable fees ran from 6% to 33% of the
  -- rent (median 15%), and about 4% of the stated ones were junk ($100, $1.000, and $4.000.000
  -- on a rent of $5.5 million). The limits leave room on both sides of that range; 14 more
  -- pages read the day after had one believable fee at 48% (a large flat with a low rent).
  select case when p.common_expenses_clp
                   between 0.02 * round(n.price_clp) and 0.50 * round(n.price_clp)
              then p.common_expenses_clp end as common_expenses_clp
) f
cross join lateral (
  select n.price_clp + coalesce(f.common_expenses_clp, 0) as total_clp
) t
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
  -- apart here.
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

-- Rollback, in this order and in one transaction (the deployed web app reads listings_v, which
-- is gone for a moment). It can be used until the pipeline writes the three columns; the
-- pages read by then are lost and can be read again.
-- Before it: if the web app that reads all_listings_v is deployed, put Vercel back on the
-- deployment before it and revert the Python that came with it, because the first statement
-- drops the view that app reads. Put scripts/verify_db.py back as it was before this file.
--   drop view public.all_listings_v;
--   drop view public.listings_v;
--   the "create view public.listings_v ..." statement of 008_common_expenses.sql, as it is
--   revoke all on table public.listings_v from public, anon, authenticated;
--   grant select on table public.listings_v to authenticated;
--   drop policy "authenticated read" on public.listing_kinds;
--   drop policy "no anonymous sessions" on public.listing_kinds;
--   drop policy "authenticated read" on public.property_pages;
--   drop policy "no anonymous sessions" on public.property_pages;
--   revoke all on table public.listing_kinds, public.property_pages from authenticated;
--   alter table public.property_data
--     drop column operation, drop column property_type, drop column cover_id;
--   notify pgrst, 'reload schema';
-- After it: take listing_kinds, property_pages and the three columns out of database.py (while
-- it declares the two tables, the next run of the pipeline or of scripts/migrate.py makes them
-- again), and then
--   drop table public.property_pages, public.listing_kinds;
--   delete from public.schema_migrations where version = '010';

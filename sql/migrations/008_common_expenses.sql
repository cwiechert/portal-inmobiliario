-- Building fees ("gastos comunes"): what a tenant pays every month on top of the rent.

-- 1. The fee in pesos exactly as the listing's page states it, junk included ("100 CLP"). NULL
--    while the page has not been read or states none. Written by listing_details.py and declared
--    in database.py too, which is where a new database gets it from.
alter table public.property_data
  add column if not exists common_expenses_clp integer;

-- 2. listings_v with three more columns at the end: the fee when it can be believed, the rent
--    plus that fee, and that total per m2. Everything else is the definition of 003, unchanged.
--    Nothing else reads the view (no other view, function or policy), so it is dropped and
--    created again; its grants go with it and come back in step 3.
drop view if exists public.listings_v;

create view public.listings_v
with (security_invoker = true) as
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
) t;

-- 3. The grants of 004 again: the browser roles hold nothing, signed-in users read.
revoke all on table public.listings_v from public, anon, authenticated;
grant select on table public.listings_v to authenticated;

notify pgrst, 'reload schema';

-- Rollback: the view goes back to what 003 defined, then the column goes. First take the three
-- columns out of what the web app asks for, the fee out of scraper.py, listing_details.py
-- and database.py (the details step would fail writing a column that is not there), and the
-- count of the 008 rule out of V5 in scripts/verify_db.py (it reads the three columns).
--   drop view public.listings_v;
--   the "create or replace view public.listings_v ..." statement of 003_views.sql, as it is
--   revoke all on table public.listings_v from public, anon, authenticated;
--   grant select on table public.listings_v to authenticated;
--   alter table public.property_data drop column common_expenses_clp;
--   notify pgrst, 'reload schema';
-- Dropping the column loses the stored fees. They can be read again, one page per active
-- listing: python -m portal_inmobiliario.listing_details --common-expenses

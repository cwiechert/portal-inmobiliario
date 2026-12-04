-- One row of context: Chile time, the latest known rates on or before today, when tracking
-- started (first scrape) and when the last scrape ran.
create or replace view public.current_rates_v
with (security_invoker = true) as
select
  t.now_cl,
  t.now_cl::date as today_cl,
  uf.rate_date   as uf_date,
  uf.clp_value   as uf_clp,
  usd.rate_date  as usd_date,
  usd.clp_value  as usd_clp,
  (select min(p.inserted_at)::date from public.property_data p) as tracking_start_date,
  (select max(p.last_seen_at)       from public.property_data p) as last_sync_at
from (select (now() at time zone 'America/Santiago') as now_cl) t
left join lateral (
  select e.rate_date, e.clp_value from public.exchange_rates e
  where e.currency = 'CLF' and e.rate_date <= t.now_cl::date
  order by e.rate_date desc limit 1
) uf on true
left join lateral (
  select e.rate_date, e.clp_value from public.exchange_rates e
  where e.currency = 'USD' and e.rate_date <= t.now_cl::date
  order by e.rate_date desc limit 1
) usd on true;

-- One row per listing with everything the list, map and table need.
-- Every conversion uses the current rates, so UF or dollar movement never counts as a price change.
create or replace view public.listings_v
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
  coalesce(hs.version_count, 0) as version_count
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
) n;

-- Price series of one listing (query with property_id = eq.<id>), converted with the current rates.
create or replace view public.price_history_v
with (security_invoker = true) as
select
  h.property_id, h.version, h.price, h.currency,
  round(n.price_clp) as price_clp,
  case when h.currency = 'CLF' then round(h.price::numeric, 2)
       else round(n.price_clp / r.uf_clp, 2) end as price_uf
from public.property_history h
cross join public.current_rates_v r
cross join lateral (
  select (case h.currency
            when 'CLP' then h.price
            when 'CLF' then h.price * r.uf_clp
            when 'USD' then h.price * r.usd_clp end)::numeric as price_clp
) n;

-- Rollback: drop view if exists public.price_history_v, public.listings_v, public.current_rates_v;
-- Later column changes: new migration with drop view + create view + the grants from 004 again.

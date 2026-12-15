-- The stored pictures are read by nobody any more.
--
-- No picture has been stored since milestone 13.2, the stored files were deleted on 2026-12-13,
-- and the web app has read the covers from the portal since bundle A. Here all_listings_v stops
-- reading property_pictures, listings_v (what the bundles before A read) is dropped, and the
-- browser roles lose property_pictures. The table itself goes in 013, once database.py no
-- longer declares it.
--
-- The storage policy of 005 ("authenticated can sign property pictures") is not dropped here:
-- storage.objects belongs to supabase_storage_admin, which postgres is no longer a member of
-- (checked on 2026-12-15), so the statement would fail and roll back this whole file. The owner
-- deletes it in the dashboard (Storage, Policies). scripts/verify_db.py expects no storage
-- policy from this file on.

-- 1. all_listings_v with the cover of property_data alone. The statement is the one of 010
--    (its step 5) with two lines changed: cover_id is p.cover_id, and the join to
--    property_pictures is gone. Made under another name, compared, and only then put in place.
create view public.all_listings_v_next with (security_invoker = true) as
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
  p.cover_id,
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

-- 2. Proof that the app gets the same thing. "except all" goes by position and by value: it
--    does not see a column renamed, one of another type with the same figures, or a numeric of
--    another scale (45.0 for 45.00), which the API would send as other text. So the columns are
--    also compared in the catalog, name and type by position, and the rows as the JSON they
--    are. Any difference raises, and the whole file is rolled back.
do $$ begin
  if (select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum)
        from pg_attribute
       where attrelid = 'public.all_listings_v'::regclass and attnum > 0 and not attisdropped)
     is distinct from
     (select string_agg(attname || ' ' || format_type(atttypid, atttypmod), ', ' order by attnum)
        from pg_attribute
       where attrelid = 'public.all_listings_v_next'::regclass and attnum > 0 and not attisdropped)
  then raise exception 'all_listings_v would get other columns'; end if;

  if exists (select * from public.all_listings_v      except all select * from public.all_listings_v_next)
  or exists (select * from public.all_listings_v_next except all select * from public.all_listings_v)
  then raise exception 'all_listings_v would change'; end if;

  if exists (select to_json(v)::text from public.all_listings_v v
             except all select to_json(n)::text from public.all_listings_v_next n)
  or exists (select to_json(n)::text from public.all_listings_v_next n
             except all select to_json(v)::text from public.all_listings_v v)
  then raise exception 'all_listings_v would change as JSON'; end if;
end $$;

drop view public.all_listings_v;
alter view public.all_listings_v_next rename to all_listings_v;
revoke all on table public.all_listings_v from public, anon, authenticated;
grant select on table public.all_listings_v to authenticated;

-- 3. listings_v: no bundle in use reads it. A tab still open on a bundle from before A gets an
--    error, and a reload brings the current one.
drop view public.listings_v;

-- 4. property_pictures: closed to the browser roles, as geo_locations is (RLS on, nothing
--    granted). Its rows are the only list of the deleted files until 013 drops the table.
drop policy "authenticated read" on public.property_pictures;
drop policy "no anonymous sessions" on public.property_pictures;
revoke all on table public.property_pictures from public, anon, authenticated;

notify pgrst, 'reload schema';

-- Rollback, in one transaction and before 013 (the statements of 010 read property_pictures).
-- all_listings_v stays as it is: step 2 proved that it gives what the view of 010 gave.
--   the "create view public.listings_v_next ..." statement of 010_kinds_and_pages.sql (its
--   step 4), as it is, then
--   alter view public.listings_v_next rename to listings_v;
--   revoke all on table public.listings_v from public, anon, authenticated;
--   grant select on table public.listings_v to authenticated;
--   grant select on table public.property_pictures to authenticated;
--   create policy "authenticated read" on public.property_pictures
--     for select to authenticated using (true);
--   create policy "no anonymous sessions" on public.property_pictures
--     as restrictive for all to authenticated
--     using ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);
--   notify pgrst, 'reload schema';
-- The storage policy of 005 can only be made again in the dashboard (Storage, Policies), with
-- the definition written in 005_storage_policy.sql. Put scripts/verify_db.py back as it was
-- before this file.

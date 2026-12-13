-- The kind of a listing has to be named from here on. Applied once the pipeline that names it has
-- run green on main, and before the first listing of another kind is stored.

-- 010 gave the two columns a default because the pipeline of that day wrote neither. That
-- pipeline knows one kind: run again once another is stored (a revert, or "Run workflow" from an
-- old branch), it would end every listing it does not see, which is every one of the others.
-- Without the default its first insert fails, its transaction is rolled back, and it writes
-- nothing. "python scripts/verify_db.py --write-checks" (V9) proves it.
alter table public.property_data
  alter column operation drop default,
  alter column property_type drop default;

-- A listing stored by that pipeline after 010 has its cover in property_pictures and none in
-- cover_id, unless a later search brought it. 010 did the same for the ones of its day.
update public.property_data p
   set cover_id = pic.source_id
  from public.property_pictures pic
 where pic.property_id = p.id and pic.position = 0 and p.cover_id is null;

-- Rollback (only while every stored listing is a rent of an apartment: a pipeline that does not
-- name the kind would store the others as one, and end them):
--   alter table public.property_data
--     alter column operation set default 'rent',
--     alter column property_type set default 'apartment';
-- The covers stay: they are right either way.

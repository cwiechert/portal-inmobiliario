-- The table of the stored pictures goes.
--
-- Its rows are the only list of the files that the pipeline stored until milestone 13.2, and
-- those files were deleted on 2026-12-13. Nothing reads or writes it since 012, and no cover is
-- known by it alone (checked on 2026-12-16). Apply this once database.py on main no longer
-- declares the table: every run makes the tables that database.py declares.
--
-- Without "cascade": if anything still depended on the table, this would fail and change nothing.
drop table public.property_pictures;

-- No rollback. An empty table can be made again with the statement in sql/README.md; its rows cannot.
-- The empty bucket "property-pictures" is deleted in the dashboard (Storage) after this.

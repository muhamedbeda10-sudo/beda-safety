-- APPLIED to the live project on 2026-12-15. DO NOT RUN AGAIN: it deletes every
-- inspection. Kept as a record of what was done.
--
-- Cleared the trial-period inspection history (1,498 inspections, 6,650 answers,
-- 2026-09-06 to 2026-12-15) before live recording starts. Equipment, schedules
-- and next due dates were left untouched. A full copy is in schema
-- backup_20261215 (not exposed to the API). Photos in the inspection-photos
-- bucket were left in place.
--
-- To restore:
--   insert into public.inspections select * from backup_20261215.inspections;
--   insert into public.inspection_answers select * from backup_20261215.inspection_answers;

create schema if not exists backup_20261215;
revoke all on schema backup_20261215 from public, anon, authenticated;

create table backup_20261215.inspections as table public.inspections;
create table backup_20261215.inspection_answers as table public.inspection_answers;
create table backup_20261215.equipment_due as
  select id, next_due_date, frequency, schedule_weekday, schedule_monthdays, interval_days
  from public.equipment;

do $$
begin
  if (select count(*) from backup_20261215.inspections) <> (select count(*) from public.inspections)
     or (select count(*) from backup_20261215.inspection_answers) <> (select count(*) from public.inspection_answers) then
    raise exception 'backup incomplete, nothing deleted';
  end if;
end $$;

delete from public.inspection_answers;
delete from public.inspections;

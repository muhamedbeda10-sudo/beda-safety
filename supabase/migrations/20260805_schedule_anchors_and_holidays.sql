-- Fixed schedule anchors + holiday calendar.
--   weekly items recur on a fixed weekday, monthly items on a fixed day of
--   month (clamped to short months); daily items skip holidays so they never
--   pile up over rest days.
-- (Full definitions applied to the project as migration
--  `schedule_anchors_and_holidays` — includes the updated
--  fn_submit_equipment_inspection recurrence.)

alter table public.equipment
  add column if not exists schedule_weekday int check (schedule_weekday between 0 and 6),
  add column if not exists schedule_monthday int check (schedule_monthday between 1 and 31);

create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('weekly', 'date')),
  weekday int check (weekday between 0 and 6),
  holiday_date date,
  name text not null default '',
  check ((kind = 'weekly' and weekday is not null and holiday_date is null)
      or (kind = 'date' and holiday_date is not null and weekday is null)),
  unique nulls not distinct (kind, weekday, holiday_date)
);

-- RLS: everyone reads, admin writes.
-- fn_is_holiday(date), fn_next_working_day(date): helpers used by the
-- recurrence logic in fn_submit_equipment_inspection.

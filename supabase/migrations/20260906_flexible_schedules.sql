-- Richer schedules: every two weeks, several fixed days in a month, or a
-- plain "every N days" interval chosen by hand.
--
-- Anchors stay optional. Most units were imported without a day of the month
-- picked and simply come round a month after each inspection; requiring one
-- would invalidate all of them.

alter table public.equipment add column if not exists schedule_monthdays int[];
alter table public.equipment add column if not exists interval_days int;

-- one day of the month becomes a list of them
update public.equipment
set schedule_monthdays = array[schedule_monthday]
where schedule_monthday is not null and schedule_monthdays is null;

alter table public.equipment drop column if exists schedule_monthday;

alter table public.equipment drop constraint if exists equipment_frequency_check;
alter table public.equipment add constraint equipment_frequency_check
  check (frequency in ('daily', 'weekly', 'biweekly', 'monthly', 'every_n_days'));

alter table public.equipment_types drop constraint if exists equipment_types_default_frequency_check;
alter table public.equipment_types add constraint equipment_types_default_frequency_check
  check (default_frequency in ('daily', 'weekly', 'biweekly', 'monthly', 'every_n_days'));

alter table public.equipment drop constraint if exists equipment_interval_days_check;
alter table public.equipment add constraint equipment_interval_days_check
  check (interval_days is null or (interval_days between 1 and 365));

alter table public.equipment drop constraint if exists equipment_schedule_monthdays_check;
alter table public.equipment add constraint equipment_schedule_monthdays_check
  check (
    schedule_monthdays is null
    or (
      array_length(schedule_monthdays, 1) between 1 and 31
      and schedule_monthdays <@ array[
        1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,
        17,18,19,20,21,22,23,24,25,26,27,28,29,30,31
      ]
    )
  );

-- "every N days" is new, so nothing legacy can be missing its interval
alter table public.equipment drop constraint if exists equipment_interval_required_check;
alter table public.equipment add constraint equipment_interval_required_check
  check (frequency <> 'every_n_days' or interval_days is not null);

-- When a unit next comes round, given its schedule and a starting date.
-- One place decides this, so the form's preview and the date written after an
-- inspection can never drift apart. Holidays are skipped at the end.
create or replace function public.fn_next_due_after(
  p_frequency text,
  p_weekday int,
  p_monthdays int[],
  p_interval_days int,
  p_from date
) returns date
language plpgsql
immutable
set search_path to 'public'
as $$
declare
  v_next date;
  v_month date;
  v_dim int;
  v_day int;
  v_cand date;
begin
  if p_frequency = 'daily' then
    v_next := p_from + 1;

  elsif p_frequency = 'weekly' then
    if p_weekday is null then
      v_next := p_from + 7;
    else
      -- the first such weekday strictly after p_from (1..7 days out)
      v_next := (p_from + 1) + ((p_weekday - extract(dow from p_from + 1)::int + 7) % 7);
    end if;

  elsif p_frequency = 'biweekly' then
    if p_weekday is null then
      v_next := p_from + 14;
    else
      -- skip a whole week first, so it lands 8..14 days out
      v_next := (p_from + 8) + ((p_weekday - extract(dow from p_from + 8)::int + 7) % 7);
    end if;

  elsif p_frequency = 'every_n_days' then
    v_next := p_from + greatest(coalesce(p_interval_days, 1), 1);

  else -- monthly
    if p_monthdays is null or array_length(p_monthdays, 1) is null then
      v_next := (p_from + interval '1 month')::date;
    else
      -- the earliest chosen day of the month that falls after p_from,
      -- looking at this month and then the next
      v_month := date_trunc('month', p_from)::date;
      for i in 0..1 loop
        v_dim := extract(day from (v_month + interval '1 month' - interval '1 day'))::int;
        foreach v_day in array (select array_agg(d order by d) from unnest(p_monthdays) d) loop
          v_cand := v_month + (least(v_day, v_dim) - 1);
          if v_cand > p_from and (v_next is null or v_cand < v_next) then
            v_next := v_cand;
          end if;
        end loop;
        exit when v_next is not null;
        v_month := (v_month + interval '1 month')::date;
      end loop;
      if v_next is null then
        v_next := (p_from + interval '1 month')::date;
      end if;
    end if;
  end if;

  return public.fn_next_working_day(v_next);
end;
$$;

grant execute on function public.fn_next_due_after(text, int, int[], int, date) to authenticated, anon;

-- fn_submit_equipment_inspection now ends with, in place of its own
-- frequency arithmetic (applied as migration `submit_uses_next_due_after`):
--
--   update public.equipment
--   set next_due_date = public.fn_next_due_after(
--     v_eq.frequency, v_eq.schedule_weekday, v_eq.schedule_monthdays,
--     v_eq.interval_days, v_today
--   )
--   where id = p_equipment_id;

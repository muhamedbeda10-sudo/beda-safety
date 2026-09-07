-- Correcting the inspection log becomes a supervisor's and an administrator's
-- job. The inspector who signed the inspection no longer edits or removes it:
-- the HSE logins are shared, so that would let anyone quietly undo their own
-- work. The buttons on the equipment page were already drawn for supervisors
-- and admins only — the functions disagreed, so a supervisor pressing them
-- got a permission error.

create or replace function public.fn_update_inspection(
  p_inspection_id uuid,
  p_note text default null,
  p_result text default null
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := public.fn_current_role();
  v_mode text;
begin
  if v_role is null or v_role not in ('supervisor', 'admin') then
    raise exception 'FORBIDDEN: no permission to edit inspections';
  end if;

  select e.inspection_mode into v_mode
  from public.inspections i
  join public.equipment e on e.id = i.equipment_id
  where i.id = p_inspection_id;

  if not found then
    raise exception 'NOT_FOUND: inspection not found';
  end if;

  if p_result is not null and p_result not in ('ok', 'not_ok') then
    raise exception 'INVALID_RESULT: invalid result value';
  end if;

  update public.inspections
  set note = nullif(trim(coalesce(p_note, '')), ''),
      overall_result = case
        when p_result in ('ok', 'not_ok') and v_mode = 'simple'
          then case when p_result = 'ok' then 'pass' else 'fail' end
        else overall_result
      end
  where id = p_inspection_id;
end;
$$;

create or replace function public.fn_delete_inspection(p_inspection_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := public.fn_current_role();
  v_eq public.equipment%rowtype;
  v_last date;
begin
  if v_role is null or v_role not in ('supervisor', 'admin') then
    raise exception 'FORBIDDEN: no permission to delete inspections';
  end if;

  select e.* into v_eq
  from public.inspections i
  join public.equipment e on e.id = i.equipment_id
  where i.id = p_inspection_id;

  if not found then
    raise exception 'NOT_FOUND: inspection not found';
  end if;

  delete from public.inspection_answers where inspection_id = p_inspection_id;
  delete from public.inspections where id = p_inspection_id;

  -- Recompute from whatever inspection is now the latest. This used to do its
  -- own daily/weekly/monthly arithmetic, which returned null — and so failed
  -- the not-null column — for the every-two-weeks and every-N-days schedules
  -- added since. Every extinguisher and hose cabinet is on two weeks now, so
  -- deleting any of their inspections was broken. One function decides when a
  -- unit next comes round; use it.
  select max((inspected_at at time zone 'Asia/Riyadh')::date) into v_last
  from public.inspections where equipment_id = v_eq.id;

  update public.equipment
  set next_due_date = case
    when v_last is null then (now() at time zone 'Asia/Riyadh')::date
    else public.fn_next_due_after(
      v_eq.frequency, v_eq.schedule_weekday, v_eq.schedule_monthdays,
      v_eq.interval_days, v_last
    )
  end
  where id = v_eq.id;
end;
$$;

revoke execute on function public.fn_update_inspection(uuid, text, text) from anon, public;
revoke execute on function public.fn_delete_inspection(uuid) from anon, public;
grant execute on function public.fn_update_inspection(uuid, text, text) to authenticated;
grant execute on function public.fn_delete_inspection(uuid) to authenticated;

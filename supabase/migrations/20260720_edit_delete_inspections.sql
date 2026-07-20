-- Allow staff to correct the log: edit an inspection's note (and result for
-- simple-mode units) or delete an inspection entirely. Writes go through
-- SECURITY DEFINER functions (direct writes to inspections stay blocked).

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
  if v_role is null or v_role not in ('inspector', 'admin') then
    raise exception 'FORBIDDEN: ليس لديك صلاحية تعديل الفحوصات';
  end if;

  select e.inspection_mode into v_mode
  from public.inspections i
  join public.equipment e on e.id = i.equipment_id
  where i.id = p_inspection_id;

  if not found then
    raise exception 'NOT_FOUND: الفحص غير موجود';
  end if;

  if p_result is not null and p_result not in ('ok', 'not_ok') then
    raise exception 'INVALID_RESULT: قيمة الحالة غير صالحة';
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
  v_eq uuid;
  v_freq text;
  v_last date;
begin
  if v_role is null or v_role not in ('inspector', 'admin') then
    raise exception 'FORBIDDEN: ليس لديك صلاحية حذف الفحوصات';
  end if;

  select equipment_id into v_eq from public.inspections where id = p_inspection_id;
  if not found then
    raise exception 'NOT_FOUND: الفحص غير موجود';
  end if;

  delete from public.inspection_answers where inspection_id = p_inspection_id;
  delete from public.inspections where id = p_inspection_id;

  select frequency into v_freq from public.equipment where id = v_eq;
  select max((inspected_at at time zone 'Asia/Riyadh')::date) into v_last
  from public.inspections where equipment_id = v_eq;

  update public.equipment
  set next_due_date = case
    when v_last is null then (now() at time zone 'Asia/Riyadh')::date
    else case v_freq
      when 'daily'   then v_last + 1
      when 'weekly'  then v_last + 7
      when 'monthly' then (v_last + interval '1 month')::date
    end
  end
  where id = v_eq;
end;
$$;

revoke execute on function public.fn_update_inspection(uuid, text, text) from anon, public;
revoke execute on function public.fn_delete_inspection(uuid) from anon, public;
grant execute on function public.fn_update_inspection(uuid, text, text) to authenticated;
grant execute on function public.fn_delete_inspection(uuid) to authenticated;

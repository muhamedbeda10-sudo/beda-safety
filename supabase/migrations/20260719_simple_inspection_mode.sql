-- ============================================================
-- Simple inspection mode:
-- equipment gets a display name; an inspection is a single
-- OK / NOT OK record (+ optional note & photo) — no checklist.
-- Inspectors can register equipment from inside the app.
-- ============================================================

-- 1) equipment display name (old rows inherit their type name below)
alter table public.equipment add column if not exists name text not null default '';

update public.equipment e
set name = t.name
from public.equipment_types t
where t.id = e.equipment_type_id and e.name = '';

-- 2) photo lives on the inspection itself in simple mode
alter table public.inspections add column if not exists photo_url text;

-- 3) default equipment type for app-created units (idempotent)
insert into public.equipment_types (name, default_frequency)
select 'معدة', 'daily'
where not exists (select 1 from public.equipment_types where name = 'معدة');

-- 4) inspectors may now create and edit equipment (admin already can)
drop policy if exists equipment_insert_admin on public.equipment;
drop policy if exists equipment_update_admin on public.equipment;

create policy equipment_insert_staff on public.equipment
  for insert to authenticated
  with check (public.fn_current_role() in ('inspector','admin'));

create policy equipment_update_staff on public.equipment
  for update to authenticated
  using (public.fn_current_role() in ('inspector','admin'))
  with check (public.fn_current_role() in ('inspector','admin'));

-- 5) one-tap inspection submit: status + note + photo, timestamped,
--    advances next_due_date — all in one transaction.
create or replace function public.fn_submit_simple_inspection(
  p_equipment_id uuid,
  p_result text,
  p_note text default null,
  p_photo_url text default null
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := public.fn_current_role();
  v_eq public.equipment%rowtype;
  v_inspection_id uuid;
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_next date;
begin
  if v_role is null or v_role not in ('inspector', 'admin') then
    raise exception 'FORBIDDEN: ليس لديك صلاحية تسجيل الفحوصات';
  end if;

  if p_result not in ('ok', 'not_ok') then
    raise exception 'INVALID_RESULT: قيمة الحالة غير صالحة';
  end if;

  select * into v_eq
  from public.equipment
  where id = p_equipment_id and is_active
  for update;

  if not found then
    raise exception 'EQUIPMENT_NOT_FOUND: المعدة غير موجودة أو غير مفعلة';
  end if;

  insert into public.inspections (equipment_id, inspector_id, overall_result, note, photo_url)
  values (
    p_equipment_id,
    auth.uid(),
    case when p_result = 'ok' then 'pass' else 'fail' end,
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_photo_url, '')), '')
  )
  returning id into v_inspection_id;

  v_next := case v_eq.frequency
    when 'daily'   then v_today + 1
    when 'weekly'  then v_today + 7
    when 'monthly' then (v_today + interval '1 month')::date
  end;

  update public.equipment set next_due_date = v_next where id = p_equipment_id;

  return v_inspection_id;
end;
$$;

revoke execute on function public.fn_submit_simple_inspection(uuid, text, text, text) from anon, public;
grant execute on function public.fn_submit_simple_inspection(uuid, text, text, text) to authenticated;

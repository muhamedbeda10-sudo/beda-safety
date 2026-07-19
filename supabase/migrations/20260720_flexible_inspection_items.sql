-- ============================================================
-- Flexible inspection items:
-- each equipment picks its own frequency and inspection mode
-- (simple ok/not_ok OR a per-equipment checklist). One RPC
-- handles both modes, snapshots checklist text, and advances
-- the due date.
-- ============================================================

-- 1) per-equipment inspection mode
alter table public.equipment
  add column if not exists inspection_mode text not null default 'simple'
  check (inspection_mode in ('simple', 'checklist'));

-- 2) per-equipment checklist (only used when mode = 'checklist')
create table if not exists public.equipment_checklist_items (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  item_text text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true
);
create index if not exists idx_ecl_equipment on public.equipment_checklist_items(equipment_id);

alter table public.equipment_checklist_items enable row level security;

drop policy if exists ecl_select on public.equipment_checklist_items;
create policy ecl_select on public.equipment_checklist_items
  for select to authenticated using (true);

drop policy if exists ecl_write on public.equipment_checklist_items;
create policy ecl_write on public.equipment_checklist_items
  for all to authenticated
  using (public.fn_current_role() in ('inspector', 'admin'))
  with check (public.fn_current_role() in ('inspector', 'admin'));

-- 3) let inspection answers reference a per-equipment checklist item
alter table public.inspection_answers alter column checklist_item_id drop not null;
alter table public.inspection_answers
  add column if not exists equipment_checklist_item_id uuid
  references public.equipment_checklist_items(id);

-- 4) unified submit: simple OR checklist, in one transaction
create or replace function public.fn_submit_equipment_inspection(
  p_equipment_id uuid,
  p_result text default null,
  p_answers jsonb default null,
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
  v_overall text;
  v_answer jsonb;
  v_has_not_ok boolean := false;
  v_count int := 0;
  v_text text;
  v_res text;
begin
  if v_role is null or v_role not in ('inspector', 'admin') then
    raise exception 'FORBIDDEN: ليس لديك صلاحية تسجيل الفحوصات';
  end if;

  select * into v_eq from public.equipment
  where id = p_equipment_id and is_active for update;
  if not found then
    raise exception 'EQUIPMENT_NOT_FOUND: المعدة غير موجودة أو غير مفعلة';
  end if;

  if v_eq.inspection_mode = 'checklist' then
    if p_answers is null or jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) = 0 then
      raise exception 'NO_ANSWERS: أجب على بنود الفحص';
    end if;

    for v_answer in select * from jsonb_array_elements(p_answers) loop
      v_res := v_answer->>'result';
      if v_res not in ('ok', 'not_ok', 'na') then
        raise exception 'INVALID_RESULT: قيمة غير صالحة لأحد البنود';
      end if;
      if v_res = 'not_ok' then v_has_not_ok := true; end if;
    end loop;

    v_overall := case when v_has_not_ok then 'fail' else 'pass' end;

    insert into public.inspections (equipment_id, inspector_id, overall_result, note, photo_url)
    values (
      p_equipment_id, auth.uid(), v_overall,
      nullif(trim(coalesce(p_note, '')), ''),
      nullif(trim(coalesce(p_photo_url, '')), '')
    )
    returning id into v_inspection_id;

    for v_answer in select * from jsonb_array_elements(p_answers) loop
      select item_text into v_text from public.equipment_checklist_items
      where id = (v_answer->>'equipment_checklist_item_id')::uuid;

      insert into public.inspection_answers (
        inspection_id, equipment_checklist_item_id, item_text_snapshot, result, note, photo_url
      ) values (
        v_inspection_id,
        (v_answer->>'equipment_checklist_item_id')::uuid,
        coalesce(v_text, v_answer->>'item_text_snapshot', ''),
        v_answer->>'result',
        nullif(trim(coalesce(v_answer->>'note', '')), ''),
        nullif(trim(coalesce(v_answer->>'photo_url', '')), '')
      );
      v_count := v_count + 1;
    end loop;

    if v_count = 0 then
      raise exception 'NO_ANSWERS: أجب على بنود الفحص';
    end if;
  else
    if p_result not in ('ok', 'not_ok') then
      raise exception 'INVALID_RESULT: قيمة الحالة غير صالحة';
    end if;
    v_overall := case when p_result = 'ok' then 'pass' else 'fail' end;

    insert into public.inspections (equipment_id, inspector_id, overall_result, note, photo_url)
    values (
      p_equipment_id, auth.uid(), v_overall,
      nullif(trim(coalesce(p_note, '')), ''),
      nullif(trim(coalesce(p_photo_url, '')), '')
    )
    returning id into v_inspection_id;
  end if;

  v_next := case v_eq.frequency
    when 'daily'   then v_today + 1
    when 'weekly'  then v_today + 7
    when 'monthly' then (v_today + interval '1 month')::date
  end;
  update public.equipment set next_due_date = v_next where id = p_equipment_id;

  return v_inspection_id;
end;
$$;

revoke execute on function public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text) from anon, public;
grant execute on function public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text) to authenticated;

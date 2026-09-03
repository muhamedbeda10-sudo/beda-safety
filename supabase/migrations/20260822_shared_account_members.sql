-- Shared logins: one account (e.g. hse1@) is used by several inspectors, so
-- each inspection records WHICH person performed it, not just the account.

create table if not exists public.profile_members (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) >= 2),
  sort_order int not null default 0,
  is_active boolean not null default true,
  unique (profile_id, name)
);
create index if not exists profile_members_profile_idx on public.profile_members(profile_id);
alter table public.profile_members enable row level security;

-- everyone signed in may read (the picker needs its own account's members);
-- only admins may write.
create policy profile_members_select on public.profile_members
  for select to authenticated using (true);
create policy profile_members_write on public.profile_members
  for all to authenticated
  using (public.fn_current_role() = 'admin')
  with check (public.fn_current_role() = 'admin');

alter table public.inspections add column if not exists inspector_name text not null default '';

-- backfill existing rows with the account name that submitted them
update public.inspections i
set inspector_name = coalesce(p.name, '')
from public.profiles p
where p.id = i.inspector_id and i.inspector_name = '';

-- the old 5-arg signature is replaced by one that also takes the person's name
drop function if exists public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text);

create or replace function public.fn_submit_equipment_inspection(
  p_equipment_id uuid,
  p_result text default null,
  p_answers jsonb default null,
  p_note text default null,
  p_photo_url text default null,
  p_inspector_name text default null
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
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
  v_month date;
  v_dim int;
  v_who text;
begin
  if v_role is null or v_role not in ('inspector', 'supervisor', 'admin') then
    raise exception 'FORBIDDEN: not allowed';
  end if;

  -- the named person if one was picked, else the account's own name
  v_who := nullif(trim(coalesce(p_inspector_name, '')), '');
  if v_who is null then
    select name into v_who from public.profiles where id = auth.uid();
  end if;

  select * into v_eq from public.equipment
  where id = p_equipment_id and is_active for update;
  if not found then
    raise exception 'EQUIPMENT_NOT_FOUND: equipment missing or inactive';
  end if;

  if v_eq.inspection_mode = 'checklist' then
    if p_answers is null or jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) = 0 then
      raise exception 'NO_ANSWERS: answers required';
    end if;

    for v_answer in select * from jsonb_array_elements(p_answers) loop
      v_res := v_answer->>'result';
      if v_res not in ('ok', 'not_ok', 'na') then
        raise exception 'INVALID_RESULT: bad item result';
      end if;
      if v_res = 'not_ok' then v_has_not_ok := true; end if;
    end loop;

    v_overall := case when v_has_not_ok then 'fail' else 'pass' end;

    insert into public.inspections (equipment_id, inspector_id, inspector_name, overall_result, note, photo_url)
    values (
      p_equipment_id, auth.uid(), coalesce(v_who, ''), v_overall,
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
      raise exception 'NO_ANSWERS: answers required';
    end if;
  else
    if p_result not in ('ok', 'not_ok') then
      raise exception 'INVALID_RESULT: bad result';
    end if;
    v_overall := case when p_result = 'ok' then 'pass' else 'fail' end;

    insert into public.inspections (equipment_id, inspector_id, inspector_name, overall_result, note, photo_url)
    values (
      p_equipment_id, auth.uid(), coalesce(v_who, ''), v_overall,
      nullif(trim(coalesce(p_note, '')), ''),
      nullif(trim(coalesce(p_photo_url, '')), '')
    )
    returning id into v_inspection_id;
  end if;

  if v_eq.frequency = 'daily' then
    v_next := public.fn_next_working_day(v_today + 1);
  elsif v_eq.frequency = 'weekly' then
    if v_eq.schedule_weekday is not null then
      v_next := v_today + (((v_eq.schedule_weekday - extract(dow from v_today)::int + 6) % 7) + 1);
    else
      v_next := v_today + 7;
    end if;
    v_next := public.fn_next_working_day(v_next);
  else
    if v_eq.schedule_monthday is not null then
      v_month := date_trunc('month', v_today)::date;
      v_dim := extract(day from (v_month + interval '1 month' - interval '1 day'))::int;
      v_next := v_month + (least(v_eq.schedule_monthday, v_dim) - 1);
      if v_next <= v_today then
        v_month := (v_month + interval '1 month')::date;
        v_dim := extract(day from (v_month + interval '1 month' - interval '1 day'))::int;
        v_next := v_month + (least(v_eq.schedule_monthday, v_dim) - 1);
      end if;
    else
      v_next := (v_today + interval '1 month')::date;
    end if;
    v_next := public.fn_next_working_day(v_next);
  end if;

  update public.equipment set next_due_date = v_next where id = p_equipment_id;

  return v_inspection_id;
end;
$function$;

grant execute on function public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text, text) to authenticated;

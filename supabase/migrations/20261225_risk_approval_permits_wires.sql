-- Three of the safety department's additions, agreed by the owner on 2026-12-24.
--
-- 1. Risk assessments: writing apart from approving. Write, send for approval,
--    then approve or return with a note. Approving is a permission of its own,
--    risk.approve: administrators have it like every permission, anyone else
--    only when it is ticked. Nobody approves what they wrote themselves. Any
--    change after sending or approving takes the assessment back to writing.
--    Every step and every change is kept in the audit log.
-- 2. The permit log: whoever records observations may see and issue permits.
-- 3. A rejected lifting wire goes out of service by itself, and comes back only
--    with a passing check by someone who manages equipment. And an inspection
--    with an item left unanswered is refused here, not only on the screen.
--
-- No existing assessment, inspection or unit is changed: an assessment already
-- approved stays approved. The old screens go on working, except that their
-- Approve button is refused.
--
-- To go back:
--   drop trigger trg_risk_assessment_guard on public.risk_assessments;
--   drop trigger trg_risk_assessment_audit on public.risk_assessments;
--   drop trigger trg_risk_section_touch on public.risk_assessment_sections;
--   drop trigger trg_risk_row_touch on public.risk_assessment_rows;
--   drop trigger trg_wire_service on public.inspections;
--   drop trigger trg_equipment_service_guard on public.equipment;
--   delete from public.profile_permissions
--   where permission in ('permits.view', 'permits.edit')
--     and granted_at = (select at from public.audit_log where action = 'grant_permits' limit 1);
--   and fn_submit_equipment_inspection as it is in 20261222_readings_categories_permits.sql;
--   fn_submit_simple_inspection may stay, it only calls that one.
--   The new columns may stay: nothing reads them then.

-- nobody at work should wait behind this file: give up instead, and run it again
set local lock_timeout = '5s';

-- ---------------------------------------------------------------- 1. risk: write / approve
alter table public.risk_assessments
  add column if not exists submitted_by uuid references public.profiles (id),
  add column if not exists submitted_at timestamptz,
  add column if not exists returned_by uuid references public.profiles (id),
  add column if not exists returned_at timestamptz,
  add column if not exists return_note text,
  -- everyone who changed it, from the first change after an approval to the next
  add column if not exists written_by uuid[] not null default '{}';

alter table public.risk_assessments drop constraint if exists risk_assessments_return_note_len;
alter table public.risk_assessments add constraint risk_assessments_return_note_len
  check (return_note is null or char_length(return_note) <= 1000);

-- Runs as the caller, on purpose: a call straight from the app arrives as
-- `authenticated`, the functions below arrive as their owner. So the approval
-- can be written by those functions and in no other way.
create or replace function public.fn_risk_assessment_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.approved_by := null;  new.approved_at := null;
    new.submitted_by := null; new.submitted_at := null;
    new.returned_by := null;  new.returned_at := null; new.return_note := null;
    new.assessed_by := auth.uid();
    new.written_by := array[auth.uid()];
    return new;
  end if;

  if (new.approved_by, new.approved_at, new.submitted_by, new.submitted_at,
      new.returned_by, new.returned_at, new.return_note, new.written_by, new.assessed_by)
     is distinct from
     (old.approved_by, old.approved_at, old.submitted_by, old.submitted_at,
      old.returned_by, old.returned_at, old.return_note, old.written_by, old.assessed_by) then
    raise exception 'RISK_STEPS: approval goes through its own steps';
  end if;

  if new is distinct from old then
    new.approved_by := null;  new.approved_at := null;
    new.submitted_by := null; new.submitted_at := null;
    if old.approved_at is not null then
      new.written_by := array[auth.uid()];
    elsif not (auth.uid() = any (new.written_by)) then
      new.written_by := new.written_by || auth.uid();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_risk_assessment_guard on public.risk_assessments;
create trigger trg_risk_assessment_guard
  before insert or update on public.risk_assessments
  for each row execute function public.fn_risk_assessment_guard();

-- A changed hazard or main point is a change of the assessment it belongs to.
create or replace function public.fn_risk_part_touch()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_ids uuid[];
  v_details jsonb;
begin
  if tg_op = 'UPDATE' then
    if new is not distinct from old then return null; end if;
    v_ids := array[old.assessment_id, new.assessment_id];
    v_details := jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new));
    v_id := new.id;
  elsif tg_op = 'INSERT' then
    v_ids := array[new.assessment_id];
    v_details := to_jsonb(new);
    v_id := new.id;
  else
    v_ids := array[old.assessment_id];
    v_details := to_jsonb(old);
    v_id := old.id;
  end if;

  -- held until this change is saved, so it cannot be sent and approved around
  -- it; not `for update`, which would block another hazard added at the same time
  perform 1 from public.risk_assessments where id = any (v_ids) order by id for no key update;

  update public.risk_assessments
  set approved_by = null, approved_at = null, submitted_by = null, submitted_at = null,
      written_by = case
        when auth.uid() is not null and approved_at is not null then array[auth.uid()]
        when auth.uid() is null or auth.uid() = any (written_by) then written_by
        else written_by || auth.uid() end
  where id = any (v_ids)
    and (approved_at is not null or submitted_at is not null
         or (auth.uid() is not null and not (auth.uid() = any (written_by))));

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_details);
  return null;
end;
$$;

drop trigger if exists trg_risk_section_touch on public.risk_assessment_sections;
create trigger trg_risk_section_touch
  after insert or update or delete on public.risk_assessment_sections
  for each row execute function public.fn_risk_part_touch();
drop trigger if exists trg_risk_row_touch on public.risk_assessment_rows;
create trigger trg_risk_row_touch
  after insert or update or delete on public.risk_assessment_rows
  for each row execute function public.fn_risk_part_touch();

-- fn_audit keeps the row before and after; it was never put on this table
drop trigger if exists trg_risk_assessment_audit on public.risk_assessments;
create trigger trg_risk_assessment_audit
  after insert or update or delete on public.risk_assessments
  for each row execute function public.fn_audit();

create or replace function public.fn_submit_risk_assessment(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.risk_assessments%rowtype;
begin
  if not public.fn_can('risk.edit') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  select * into v from public.risk_assessments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: assessment missing'; end if;
  if v.approved_at is not null or v.submitted_at is not null then
    raise exception 'RISK_CHANGED: already sent or approved';
  end if;
  if not exists (
    select 1 from public.risk_assessment_rows r
    left join public.risk_assessment_sections s on s.id = r.section_id
    where r.assessment_id = p_id and r.is_enabled and coalesce(s.is_enabled, true)
  ) then
    raise exception 'RISK_EMPTY: no hazards';
  end if;
  update public.risk_assessments
  set submitted_by = auth.uid(), submitted_at = now(),
      returned_by = null, returned_at = null, return_note = null
  where id = p_id;
end;
$$;

-- p_submitted_at is the sending the approver was looking at. If it was changed
-- and sent again meanwhile, they have not read what they are approving.
create or replace function public.fn_approve_risk_assessment(p_id uuid, p_submitted_at timestamptz)
returns void language plpgsql security definer set search_path = public as $$
declare v public.risk_assessments%rowtype;
begin
  if not public.fn_can('risk.approve') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  select * into v from public.risk_assessments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: assessment missing'; end if;
  if v.approved_at is not null or v.submitted_at is null
     or v.submitted_at is distinct from p_submitted_at then
    raise exception 'RISK_CHANGED: changed since it was opened';
  end if;
  if auth.uid() is not distinct from v.assessed_by
     or auth.uid() is not distinct from v.submitted_by
     or auth.uid() = any (v.written_by) then
    raise exception 'RISK_OWN: a writer cannot approve';
  end if;
  update public.risk_assessments
  set approved_by = auth.uid(), approved_at = now()
  where id = p_id;
end;
$$;

create or replace function public.fn_return_risk_assessment(
  p_id uuid, p_submitted_at timestamptz, p_note text
) returns void language plpgsql security definer set search_path = public as $$
declare v public.risk_assessments%rowtype;
begin
  if not public.fn_can('risk.approve') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) not between 1 and 1000 then
    raise exception 'NOTE_REQUIRED: say what has to change';
  end if;
  select * into v from public.risk_assessments where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: assessment missing'; end if;
  if v.approved_at is not null or v.submitted_at is null
     or v.submitted_at is distinct from p_submitted_at then
    raise exception 'RISK_CHANGED: changed since it was opened';
  end if;
  update public.risk_assessments
  set submitted_by = null, submitted_at = null,
      returned_by = auth.uid(), returned_at = now(), return_note = btrim(p_note)
  where id = p_id;
end;
$$;


-- ---------------------------------------------------------------- 2. who records permits
with granted as (
  insert into public.profile_permissions (profile_id, permission, granted_at)
  select pp.profile_id, x.perm, now()
  from public.profile_permissions pp
  join public.profiles p on p.id = pp.profile_id and p.is_active and p.role = 'user'
  cross join (values ('permits.view'), ('permits.edit')) x (perm)
  where pp.permission = 'observations.edit'
  on conflict do nothing
  returning profile_id
)
insert into public.audit_log (action, entity, details, at)
select 'grant_permits', 'profile_permissions', jsonb_build_object('people', count(distinct profile_id)), now()
from granted having count(*) > 0;

-- ---------------------------------------------------------------- 3. a rejected wire
alter table public.equipment
  add column if not exists out_of_service_at timestamptz,
  add column if not exists out_of_service_reason text;

-- as with the approval: only the trigger below writes these two
create or replace function public.fn_equipment_service_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.out_of_service_at := null;
    new.out_of_service_reason := null;
  elsif (new.out_of_service_at, new.out_of_service_reason)
          is distinct from (old.out_of_service_at, old.out_of_service_reason)
     or (old.out_of_service_at is not null and new.category is distinct from old.category) then
    raise exception 'OUT_OF_SERVICE: only a passing check brings it back';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_equipment_service_guard on public.equipment;
create trigger trg_equipment_service_guard
  before insert or update on public.equipment
  for each row execute function public.fn_equipment_service_guard();

-- the checks that may bring a wire back: passed, by someone who manages equipment
alter table public.inspections
  add column if not exists returns_wire boolean not null default false;

create or replace function public.fn_wire_service()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_eq public.equipment%rowtype;
  v_fail public.inspections%rowtype;
begin
  select * into v_eq from public.equipment
  where id = case when tg_op = 'DELETE' then old.equipment_id else new.equipment_id end
    and category = 'wire';
  if not found then return null; end if;

  if tg_op = 'INSERT' then
    if new.overall_result = 'fail' then
      update public.equipment
      set out_of_service_at = now(), out_of_service_reason = coalesce(new.note, '')
      where id = v_eq.id;
    elsif public.fn_can('equipment.manage') then
      update public.inspections set returns_wire = true where id = new.id;
      update public.equipment
      set out_of_service_at = null, out_of_service_reason = null
      where id = v_eq.id and out_of_service_at is not null;
    end if;
    return null;
  end if;

  if tg_op = 'UPDATE' and new.overall_result = 'fail'
     and nullif(btrim(coalesce(new.note, '')), '') is null then
    raise exception 'REASON_REQUIRED: a rejected wire needs a rejection reason';
  end if;

  -- a check was corrected or deleted. It matters when it became a rejection,
  -- when it was one that brings a wire back, or when the wire is out already
  -- and its reason may have been corrected.
  if v_eq.out_of_service_at is null and not (
    case when tg_op = 'DELETE' then old.returns_wire
         else new.overall_result = 'fail' and old.overall_result <> 'fail' end
  ) then
    return null;
  end if;

  select * into v_fail from public.inspections
  where equipment_id = v_eq.id and overall_result = 'fail'
  order by inspected_at desc limit 1;
  if not found or exists (
    select 1 from public.inspections
    where equipment_id = v_eq.id and returns_wire and overall_result = 'pass'
      and inspected_at > v_fail.inspected_at
  ) then
    return null;
  end if;

  update public.equipment
  set out_of_service_at = coalesce(out_of_service_at, now()),
      out_of_service_reason = coalesce(v_fail.note, '')
  where id = v_eq.id;
  return null;
end;
$$;

drop trigger if exists trg_wire_service on public.inspections;
create trigger trg_wire_service
  after insert or delete or update of overall_result, note on public.inspections
  for each row execute function public.fn_wire_service();


-- The same function as in 20261222_readings_categories_permits.sql, with one
-- more refusal: an item left out or sent twice, or a number or date left empty.
create or replace function public.fn_submit_equipment_inspection(
  p_equipment_id uuid,
  p_result text default null,
  p_answers jsonb default null,
  p_note text default null,
  p_photo_url text default null,
  p_inspector_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_eq public.equipment%rowtype;
  v_inspection_id uuid;
  v_today date := (now() at time zone 'Asia/Riyadh')::date;
  v_overall text;
  v_answer jsonb;
  v_item public.equipment_checklist_items%rowtype;
  v_has_not_ok boolean := false;
  v_count int := 0;
  v_res text;
  v_val text;
  v_num numeric;
  v_date date;
  v_who text;
  v_shared boolean;
  v_rows jsonb := '[]'::jsonb;
  v_seen uuid[] := '{}';
  v_missing text;
begin
  if not public.fn_can('inspections.submit') then
    raise exception 'FORBIDDEN: not allowed';
  end if;

  v_who := nullif(trim(coalesce(p_inspector_name, '')), '');
  select exists (
    select 1 from public.profile_members
    where profile_id = auth.uid() and is_active
  ) into v_shared;

  if v_shared then
    -- a shared login must name one of its own people, and nothing else
    if v_who is null or not exists (
      select 1 from public.profile_members
      where profile_id = auth.uid() and is_active and name = v_who
    ) then
      raise exception 'INSPECTOR_REQUIRED: sign in with your own password';
    end if;
  elsif v_who is null then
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

    -- work out every item's result first; readings are judged here, not trusted
    for v_answer in select * from jsonb_array_elements(p_answers) loop
      select * into v_item from public.equipment_checklist_items
      where id = (v_answer->>'equipment_checklist_item_id')::uuid
        and equipment_id = p_equipment_id;
      if not found then
        raise exception 'INVALID_ITEM: checklist item does not belong to this unit';
      end if;
      if v_item.id = any (v_seen) then
        raise exception 'INVALID_ITEM: the same item was sent twice';
      end if;
      v_seen := v_seen || v_item.id;

      v_val := nullif(trim(coalesce(v_answer->>'value', '')), '');
      if v_item.kind = 'check' then
        v_res := v_answer->>'result';
        v_val := null;
        if v_res is null or v_res not in ('ok', 'not_ok', 'na') then
          raise exception 'INVALID_RESULT: bad item result';
        end if;
      elsif v_val is null then
        -- an empty note is an answer, an empty number or date is not
        if v_item.kind <> 'text' then
          raise exception 'INCOMPLETE: no reading for %', v_item.item_text;
        end if;
        v_res := 'na';
      elsif v_item.kind = 'number' then
        if v_val !~ '^-?[0-9]+([.,][0-9]+)?$' then
          raise exception 'INVALID_READING: % is not a number', v_val;
        end if;
        v_val := replace(v_val, ',', '.');
        v_num := v_val::numeric;
        v_res := case
          when v_item.min_value is not null and v_num < v_item.min_value then 'not_ok'
          when v_item.max_value is not null and v_num > v_item.max_value then 'not_ok'
          else 'ok' end;
      elsif v_item.kind = 'date' then
        begin
          v_date := v_val::date;
        exception when others then
          raise exception 'INVALID_READING: % is not a date', v_val;
        end;
        v_val := to_char(v_date, 'YYYY-MM-DD');
        -- an expiry date already past fails the item
        v_res := case when v_date < v_today then 'not_ok' else 'ok' end;
      else
        -- free text is a record, it does not pass or fail the unit
        v_res := 'na';
      end if;

      if v_res = 'not_ok' then v_has_not_ok := true; end if;
      v_rows := v_rows || jsonb_build_object(
        'id', v_item.id, 'text', v_item.item_text, 'result', v_res, 'value', v_val,
        'note', nullif(trim(coalesce(v_answer->>'note', '')), ''),
        'photo', nullif(trim(coalesce(v_answer->>'photo_url', '')), '')
      );
    end loop;

    -- every working item of the unit has to be answered, not only on the screen
    select c.item_text into v_missing
    from public.equipment_checklist_items c
    where c.equipment_id = p_equipment_id and c.is_active
      and c.kind <> 'text' and not (c.id = any (v_seen))
    order by c.sort_order limit 1;
    if found then
      raise exception 'INCOMPLETE: not answered: %', v_missing;
    end if;

    v_overall := case when v_has_not_ok then 'fail' else 'pass' end;
  else
    if p_result not in ('ok', 'not_ok') then
      raise exception 'INVALID_RESULT: bad result';
    end if;
    v_overall := case when p_result = 'ok' then 'pass' else 'fail' end;
  end if;

  -- a rejected wire must say why
  if v_eq.category = 'wire' and v_overall = 'fail'
     and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'REASON_REQUIRED: a rejected wire needs a rejection reason';
  end if;

  insert into public.inspections (equipment_id, inspector_id, inspector_name, overall_result, note, photo_url)
  values (
    p_equipment_id, auth.uid(), coalesce(v_who, ''), v_overall,
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_photo_url, '')), '')
  )
  returning id into v_inspection_id;

  for v_answer in select * from jsonb_array_elements(v_rows) loop
    insert into public.inspection_answers (
      inspection_id, equipment_checklist_item_id, item_text_snapshot, result, value, note, photo_url
    ) values (
      v_inspection_id,
      (v_answer->>'id')::uuid,
      coalesce(v_answer->>'text', ''),
      v_answer->>'result',
      v_answer->>'value',
      v_answer->>'note',
      v_answer->>'photo'
    );
    v_count := v_count + 1;
  end loop;

  if v_eq.inspection_mode = 'checklist' and v_count = 0 then
    raise exception 'NO_ANSWERS: answers required';
  end if;

  update public.equipment
  set next_due_date = public.fn_next_due_after(
    v_eq.frequency, v_eq.schedule_weekday, v_eq.schedule_monthdays, v_eq.interval_days, v_today
  )
  where id = p_equipment_id;

  return v_inspection_id;
end;
$$;

-- The first version of the submit, from before readings and wires. No screen has
-- called it since, but it still answered, without the rules above. Same rights.
create or replace function public.fn_submit_simple_inspection(
  p_equipment_id uuid,
  p_result text,
  p_note text default null,
  p_photo_url text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  return public.fn_submit_equipment_inspection(
    p_equipment_id, p_result, null, p_note, p_photo_url, null
  );
end;
$$;

-- ---------------------------------------------------------------- who may call what
-- the triggers by nobody; the three steps of an approval by people signed in,
-- and each of them asks for its permission itself
revoke all on function public.fn_risk_assessment_guard(), public.fn_risk_part_touch(), public.fn_equipment_service_guard(), public.fn_wire_service() from public, anon, authenticated;
revoke all on function public.fn_submit_risk_assessment(uuid), public.fn_approve_risk_assessment(uuid, timestamptz), public.fn_return_risk_assessment(uuid, timestamptz, text) from public, anon;
grant execute on function public.fn_submit_risk_assessment(uuid), public.fn_approve_risk_assessment(uuid, timestamptz), public.fn_return_risk_assessment(uuid, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------- announce it
insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-24',
       'اعتماد تقييم المخاطر، والواير المرفوض، وتسجيل التصاريح',
       E'• تقييم المخاطر: اللي بيكتب بيبعت للاعتماد، والمدير يعتمد أو يرجّعه بملاحظة. محدش بيعتمد اللي كتبه.\n• أي تعديل في تقييم معتمد بيرجّعه للكتابة، ويتبعت للاعتماد من جديد.\n• الواير المرفوض بيخرج من الخدمة لوحده، واللي يمسحه يشوف "ممنوع الاستخدام" والسبب. بيرجع بفحص سليم من مسؤول المعدات.\n• اللي بيسجل الملاحظات بقى يقدر يسجل تصاريح العمل.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates where title = 'اعتماد تقييم المخاطر، والواير المرفوض، وتسجيل التصاريح'
);

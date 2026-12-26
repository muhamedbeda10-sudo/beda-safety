-- First-aid boxes: a thing with an expiry date may be answered "missing".
--
-- The same fn_submit_equipment_inspection as in
-- 20261225_risk_approval_permits_wires.sql, with one more answer: a dated item sent
-- as not_ok with no date is recorded as not OK. Before, it was refused, and a round
-- could not be saved while something was missing from the box. Nothing else changes:
-- no table, no row, no permission. The older screens never send this answer.
--
-- The way back: run the same function again from 20261225. Rounds already saved stay.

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
      elsif v_item.kind = 'date' and v_val is null and v_answer->>'result' = 'not_ok' then
        -- the thing the date is about is not there
        v_res := 'not_ok';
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

insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-24',
       'صناديق الإسعافات، والملاحظة من بند مش سليم',
       E'• صندوق إسعافات جديد بيبدأ بمحتويات نموذج القسم، وكل صنف ليه تاريخ صلاحيته. الصنف الناقص بيتعلّم "Missing".\n• بعد أي فحص، كل بند مش سليم جنبه زرار يسجله ملاحظة، ومكتوب فيها البند.\n• إكسل التصاريح فيه ورقة زيادة بأعمدة سجل القسم.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (select 1 from public.app_updates where title = 'صناديق الإسعافات، والملاحظة من بند مش سليم');

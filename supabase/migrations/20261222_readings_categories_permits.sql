-- Safety App Additions (2026-12-22)
--
--  1. Reading items in a checklist: besides OK / Not OK, an item can ask for a
--     number (pressure, water or fuel level), a date (nearest expiry) or a short
--     text (shortages, faults). A number outside its min/max, or a date already
--     past, marks the item Not OK on the server, so the unit fails on its own.
--  2. Three new unit categories, each scanned by QR like any unit:
--     first-aid box, lifting wire / sling, fire-pump room.
--     A wire that fails must say why (rejection reason).
--  3. BOS: an HSE observation can be raised from a department walk-round and is
--     linked to that department.
--  4. Permit-to-work log: one row per permit, numbered PTW-<year>-<seq>, with an
--     audit trail; open / closed / cancelled.
--
-- Safe to run more than once.

-- ---------------------------------------------------------------- 1. readings
alter table public.equipment_checklist_items
  add column if not exists kind text not null default 'check',
  add column if not exists unit text not null default '',
  add column if not exists min_value numeric,
  add column if not exists max_value numeric;

alter table public.equipment_checklist_items drop constraint if exists equipment_checklist_items_kind_check;
alter table public.equipment_checklist_items add constraint equipment_checklist_items_kind_check
  check (kind in ('check', 'number', 'date', 'text'));
alter table public.equipment_checklist_items drop constraint if exists equipment_checklist_items_unit_len;
alter table public.equipment_checklist_items add constraint equipment_checklist_items_unit_len
  check (char_length(unit) <= 20);
alter table public.equipment_checklist_items drop constraint if exists equipment_checklist_items_range_check;
alter table public.equipment_checklist_items add constraint equipment_checklist_items_range_check
  check (min_value is null or max_value is null or min_value <= max_value);

alter table public.inspection_answers add column if not exists value text;
alter table public.inspection_answers drop constraint if exists inspection_answers_value_len;
alter table public.inspection_answers add constraint inspection_answers_value_len
  check (value is null or char_length(value) <= 500);

-- ---------------------------------------------------------------- 2. categories
alter table public.equipment drop constraint if exists equipment_category_check;
alter table public.equipment add constraint equipment_category_check
  check (category in ('extinguisher', 'panel', 'hose', 'department', 'first_aid', 'wire', 'pump_room', 'other'));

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

      v_val := nullif(trim(coalesce(v_answer->>'value', '')), '');
      if v_item.kind = 'check' then
        v_res := v_answer->>'result';
        v_val := null;
        if v_res is null or v_res not in ('ok', 'not_ok', 'na') then
          raise exception 'INVALID_RESULT: bad item result';
        end if;
      elsif v_val is null then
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

revoke all on function public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text, text) from public, anon;
grant execute on function public.fn_submit_equipment_inspection(uuid, text, jsonb, text, text, text) to authenticated;

-- ---------------------------------------------------------------- 3. BOS → observation
alter table public.hse_observations
  add column if not exists equipment_id uuid references public.equipment (id) on delete set null;
create index if not exists hse_observations_equipment_idx
  on public.hse_observations (equipment_id, observed_on);

-- ---------------------------------------------------------------- 4. permit-to-work log
create table if not exists public.work_permits (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) default auth.uid(),
  updated_by uuid references public.profiles (id),

  permit_year int not null default 0,
  seq int not null default 0,
  permit_no text not null default '',

  issued_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  permit_types text[] not null default '{}' check (
    cardinality(permit_types) between 1 and 8
    and permit_types <@ array['hot', 'height', 'confined', 'electrical', 'lifting', 'excavation', 'cold', 'other']
  ),
  factory text not null default '' check (char_length(factory) <= 40),
  location text not null default '' check (char_length(location) <= 300),
  work_description text not null check (char_length(btrim(work_description)) between 1 and 2000),
  contractor text not null default '' check (char_length(contractor) <= 200),
  performer text not null default '' check (char_length(performer) <= 200),
  workers_count int check (workers_count between 1 and 500),
  issuer text not null default '' check (char_length(issuer) <= 200),
  valid_from timestamptz not null,
  valid_to timestamptz not null,
  precautions text not null default '' check (char_length(precautions) <= 2000),

  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  closed_at timestamptz,
  closed_by uuid references public.profiles (id),
  close_note text not null default '' check (char_length(close_note) <= 1000),

  constraint work_permits_window check (valid_to > valid_from),
  constraint work_permits_window_len check (valid_to - valid_from <= interval '14 days')
);

create unique index if not exists work_permits_number_uq on public.work_permits (permit_year, seq);
create index if not exists work_permits_issued_idx on public.work_permits (issued_on desc);
create index if not exists work_permits_status_idx on public.work_permits (status, valid_to);

create or replace function public.fn_work_permit_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.permit_year := extract(year from new.issued_on)::int;
    -- the lock keeps two people saving at once from getting the same number
    perform pg_advisory_xact_lock(hashtext('ptw:' || new.permit_year));
    select coalesce(max(seq), 0) + 1 into new.seq
    from public.work_permits where permit_year = new.permit_year;
    new.permit_no := 'PTW-' || new.permit_year || '-' || lpad(new.seq::text, 4, '0');
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  else
    -- the number is the permit's identity: it never changes after issue
    new.permit_year := old.permit_year;
    new.seq := old.seq;
    new.permit_no := old.permit_no;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;

  new.updated_at := now();
  new.updated_by := auth.uid();

  if new.status in ('closed', 'cancelled') then
    if tg_op = 'INSERT' or old.status is distinct from new.status then
      new.closed_at := now();
      new.closed_by := auth.uid();
    else
      new.closed_at := old.closed_at;
      new.closed_by := old.closed_by;
    end if;
  else
    new.closed_at := null;
    new.closed_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_work_permit_stamp on public.work_permits;
create trigger trg_work_permit_stamp
  before insert or update on public.work_permits
  for each row execute function public.fn_work_permit_stamp();

create or replace function public.fn_work_permit_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row public.work_permits;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_action := 'delete';
  else
    v_row := new;
    v_action := case
      when tg_op = 'INSERT' then 'create'
      when old.status is distinct from new.status then 'status:' || new.status
      else 'update' end;
  end if;
  insert into public.audit_log (action, entity, entity_id, user_id, details)
  values (v_action, 'work_permit', v_row.id, auth.uid(),
          jsonb_build_object('permit_no', v_row.permit_no, 'status', v_row.status));
  return null;
end;
$$;

drop trigger if exists trg_work_permit_audit on public.work_permits;
create trigger trg_work_permit_audit
  after insert or update or delete on public.work_permits
  for each row execute function public.fn_work_permit_audit();

revoke all on function public.fn_work_permit_stamp() from public, anon, authenticated;
revoke all on function public.fn_work_permit_audit() from public, anon, authenticated;

alter table public.work_permits enable row level security;

drop policy if exists work_permits_select on public.work_permits;
create policy work_permits_select on public.work_permits
  for select to authenticated using (public.fn_can('permits.view'));

drop policy if exists work_permits_insert on public.work_permits;
create policy work_permits_insert on public.work_permits
  for insert to authenticated with check (public.fn_can('permits.edit'));

drop policy if exists work_permits_update on public.work_permits;
create policy work_permits_update on public.work_permits
  for update to authenticated
  using (public.fn_can('permits.edit')) with check (public.fn_can('permits.edit'));

drop policy if exists work_permits_delete on public.work_permits;
create policy work_permits_delete on public.work_permits
  for delete to authenticated using (public.fn_is_admin());

-- ---------------------------------------------------------------- announce it
insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-22',
       'إسعافات أولية، وايرات، غرفة طلمبات، تصاريح عمل، وملاحظات BOS',
       E'• أنواع جديدة في المعدات بالـ QR: صندوق إسعافات أولية، واير/سلينج (صلب أو قماش)، غرفة طلمبات — كلهم أسبوعي وبقايمة فحص جاهزة.\n• بنود قراءة في الفحص: رقم (الضغط، مستوى المياه والسولار)، تاريخ (أقرب تاريخ صلاحية)، ونص (النواقص، الأعطال). القراءة اللي برّه الحدود أو التاريخ اللي فات بيخلّي الفحص "غير سليم" لوحده.\n• الواير المرفوض لازم يتكتب سبب الرفض.\n• في مرور BOS على الأقسام: زرار "سجّل ملاحظة" بيفتح الـ Observation مربوطة بالقسم، والملاحظات بتظهر في شيت BOS الأسبوعي.\n• تبويب جديد "تصاريح العمل": سجل التصاريح برقم تلقائي، مفتوح/مقفول/ملغي، وتصدير Excel.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates where title = 'إسعافات أولية، وايرات، غرفة طلمبات، تصاريح عمل، وملاحظات BOS'
);

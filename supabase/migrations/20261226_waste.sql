-- The waste section, agreed by the owner on 2026-12-24.
--
-- 1. Companies: who carries the waste and who receives it, with the date the
--    carrier's licence ends. Stopped, never deleted.
-- 2. Pickups: one record for each truck, with a quantity for each kind of waste
--    in its own unit. Saved and cancelled by the functions below and in no
--    other way; nothing here is deleted. The department's three monthly forms
--    (F-HSE-10-01, 02 and 03) are added up from it.
-- 3. A picture of the signed form of each truck, in a closed bucket.
-- 4. Three permissions: waste.view, waste.edit (record a pickup) and waste.docs
--    (companies now, contracts and papers later). The working accounts that
--    record observations get the first two; waste.docs is given to nobody.
--
-- Everything here is new. No existing row or table is changed.
--
-- To go back (only while nothing was recorded, or after it was exported):
--   delete from public.profile_permissions where permission like 'waste.%';
--   drop table public.waste_pickup_lines, public.waste_pickups, public.waste_companies;
--   drop function public.fn_save_waste_pickup(uuid, timestamptz, jsonb),
--     public.fn_cancel_waste_pickup(uuid, timestamptz, text), public.fn_waste_company_stamp();
--   drop policy waste_forms_read on storage.objects;
--   drop policy waste_forms_upload on storage.objects;
--   The bucket waste-forms may stay: nobody can reach it then.
--   Putting the older screens back is enough by itself: they do not read these tables.

set local lock_timeout = '5s';

-- ---------------------------------------------------------------- 1. companies
create table if not exists public.waste_companies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) default auth.uid(),
  updated_by uuid references public.profiles (id),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- one company may do both
  is_carrier boolean not null default true,
  is_receiver boolean not null default false,
  licence_no text not null default '' check (char_length(licence_no) <= 100),
  licence_expires_on date,
  note text not null default '' check (char_length(note) <= 1000),
  is_active boolean not null default true,
  constraint waste_companies_does_something check (is_carrier or is_receiver)
);

create unique index if not exists waste_companies_name_uq
  on public.waste_companies (lower(btrim(name)));

create or replace function public.fn_waste_company_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := auth.uid();
  else
    new.id := old.id;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
  end if;
  new.name := btrim(new.name);
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists trg_waste_company_stamp on public.waste_companies;
create trigger trg_waste_company_stamp
  before insert or update on public.waste_companies
  for each row execute function public.fn_waste_company_stamp();

drop trigger if exists trg_waste_company_audit on public.waste_companies;
create trigger trg_waste_company_audit
  after insert or update or delete on public.waste_companies
  for each row execute function public.fn_audit();

alter table public.waste_companies enable row level security;

create policy waste_companies_select on public.waste_companies
  for select to authenticated using (public.fn_can('waste.view'));
create policy waste_companies_insert on public.waste_companies
  for insert to authenticated with check (public.fn_can('waste.docs'));
create policy waste_companies_update on public.waste_companies
  for update to authenticated
  using (public.fn_can('waste.docs')) with check (public.fn_can('waste.docs'));
-- no policy for deleting: a company is stopped, and its pickups keep its name

-- ---------------------------------------------------------------- 2. pickups
create table if not exists public.waste_pickups (
  id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),

  -- the opened form that saved it last
  form_id uuid,

  pickup_year int not null,
  seq int not null,
  pickup_no text not null,

  picked_on date not null,
  factory text not null check (factory in ('F1', 'F2', 'F2 EXT', 'F3', 'F4')),
  carrier_id uuid not null references public.waste_companies (id),
  receiver_id uuid references public.waste_companies (id),
  vehicle_no text not null default '' check (char_length(vehicle_no) <= 60),
  driver_name text not null default '' check (char_length(driver_name) <= 200),
  manifest_no text not null default '' check (char_length(manifest_no) <= 100),
  note text not null default '' check (char_length(note) <= 1000),
  -- why it left with a carrier whose licence had ended
  licence_reason text not null default '' check (char_length(licence_reason) <= 1000),
  signed_forms text[] not null default '{}' check (cardinality(signed_forms) <= 4),

  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id),
  cancel_reason text not null default '' check (char_length(cancel_reason) <= 1000),
  constraint waste_pickups_cancel_reason check (cancelled_at is null or btrim(cancel_reason) <> '')
);

create unique index if not exists waste_pickups_number_uq on public.waste_pickups (pickup_year, seq);
create index if not exists waste_pickups_date_idx on public.waste_pickups (picked_on desc);

-- The unit is written with each quantity: the department's forms do not name
-- one, except kilograms for the clinic. Units are never added to one another.
create table if not exists public.waste_pickup_lines (
  pickup_id uuid not null references public.waste_pickups (id),
  waste_type text not null check (waste_type in (
    'oily_ppe', 'oil', 'neon_lamps', 'paint_powder', 'chemical_containers', 'batteries',
    'sludge', 'industrial_wastewater',
    'sheet_metal', 'plastic', 'galvanized_sheet', 'empty_drums', 'wood', 'cardboard',
    'clinic')),
  quantity numeric(12, 3) not null check (quantity > 0 and quantity <> 'NaN'),
  unit text not null check (unit in ('kg', 'ton', 'litre', 'm3', 'piece')),
  primary key (pickup_id, waste_type),
  constraint waste_lines_clinic_kg check (waste_type <> 'clinic' or unit = 'kg')
);

alter table public.waste_pickups enable row level security;
alter table public.waste_pickup_lines enable row level security;

create policy waste_pickups_select on public.waste_pickups
  for select to authenticated using (public.fn_can('waste.view'));
create policy waste_pickup_lines_select on public.waste_pickup_lines
  for select to authenticated using (public.fn_can('waste.view'));

-- p_id is made by the screen, so a save pressed twice, or sent again after the
-- connection dropped, is one record. p_seen is the updated_at the person was
-- looking at, or null for a new one.
create or replace function public.fn_save_waste_pickup(
  p_id uuid, p_seen timestamptz, p_pickup jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v public.waste_pickups%rowtype;
  v_carrier public.waste_companies%rowtype;
  v_before jsonb;
  v_exists boolean;
  v_on date;
  v_year int;
  v_seq int;
  v_carrier_id uuid := nullif(p_pickup->>'carrier_id', '')::uuid;
  v_receiver_id uuid := nullif(p_pickup->>'receiver_id', '')::uuid;
  v_reason text := btrim(coalesce(p_pickup->>'licence_reason', ''));
  v_form_id uuid := nullif(p_pickup->>'form_id', '')::uuid;
  v_forms text[];
  v_lines jsonb := p_pickup->'lines';
begin
  if not public.fn_can('waste.edit') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  if p_id is null or v_carrier_id is null then
    raise exception 'INVALID_INPUT: carrier missing';
  end if;

  -- the same record saved twice at once waits here for the first
  perform pg_advisory_xact_lock(hashtextextended('waste:' || p_id::text, 0));
  select * into v from public.waste_pickups where id = p_id for update;
  v_exists := found;
  if v_exists then
    if v.cancelled_at is not null then
      raise exception 'WASTE_CANCELLED: cancelled';
    end if;
    -- a save whose answer never arrived may be sent again from the same opened form
    if v.updated_at is distinct from p_seen
       and (v.updated_by = auth.uid() and v.form_id = v_form_id) is not true then
      raise exception 'WASTE_CHANGED: changed since it was opened';
    end if;
    select to_jsonb(v) || jsonb_build_object('lines', coalesce(jsonb_agg(to_jsonb(l) - 'pickup_id' order by l.waste_type), '[]'))
    into v_before from public.waste_pickup_lines l where l.pickup_id = p_id;
  elsif p_seen is not null then
    raise exception 'NOT_FOUND: pickup missing';
  end if;

  v_on := (p_pickup->>'picked_on')::date;
  if v_on is null or v_on > (now() at time zone 'Asia/Riyadh')::date or v_on < date '2017-01-01' then
    raise exception 'WASTE_DATE: a pickup is recorded once it has left';
  end if;

  if v_lines is null or jsonb_typeof(v_lines) <> 'array' or jsonb_array_length(v_lines) = 0 then
    raise exception 'WASTE_EMPTY: no quantities';
  end if;

  select * into v_carrier from public.waste_companies where id = v_carrier_id for share;
  if not found or (not (v_exists and v.carrier_id = v_carrier_id)
                   and not (v_carrier.is_active and v_carrier.is_carrier)) then
    raise exception 'WASTE_COMPANY: not a working carrier';
  end if;
  if v_receiver_id is not null
     and not (v_exists and v.receiver_id is not distinct from v_receiver_id)
     and not exists (select 1 from public.waste_companies
                     where id = v_receiver_id and is_active and is_receiver) then
    raise exception 'WASTE_COMPANY: not a working receiver';
  end if;

  if v_carrier.licence_expires_on is not null and v_carrier.licence_expires_on < v_on then
    if v_reason = '' then
      raise exception 'LICENCE_EXPIRED: say why it left with this carrier';
    end if;
  elsif v_exists and v.carrier_id = v_carrier_id
        and (v.picked_on = v_on or (v_carrier.licence_expires_on < v.picked_on) is not true) then
    -- the licence was renewed since: why this truck left before that is still true.
    -- A date corrected to a day the licence covered needs no reason any more
    v_reason := v.licence_reason;
  else
    v_reason := '';
  end if;

  select coalesce(array_agg(x), '{}') into v_forms
  from jsonb_array_elements_text(coalesce(p_pickup->'signed_forms', '[]')) x;
  if exists (
    select 1 from unnest(v_forms) f
    where not exists (select 1 from storage.objects o where o.bucket_id = 'waste-forms' and o.name = f)
  ) then
    raise exception 'INVALID_INPUT: a picture that was not uploaded';
  end if;

  if not v_exists then
    v_year := extract(year from v_on)::int;
    -- the lock keeps two people saving at once from getting the same number
    perform pg_advisory_xact_lock(hashtext('waste-no:' || v_year));
    select coalesce(max(seq), 0) + 1 into v_seq from public.waste_pickups where pickup_year = v_year;
    insert into public.waste_pickups (
      id, created_by, updated_by, pickup_year, seq, pickup_no, picked_on, factory, carrier_id)
    values (p_id, auth.uid(), auth.uid(), v_year, v_seq,
            'HW-' || v_year || '-' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0'), v_on, p_pickup->>'factory', v_carrier_id);
  end if;

  -- the number was given once and stays, whatever is corrected later
  update public.waste_pickups set
    picked_on = v_on,
    factory = p_pickup->>'factory',
    carrier_id = v_carrier_id,
    receiver_id = v_receiver_id,
    vehicle_no = btrim(coalesce(p_pickup->>'vehicle_no', '')),
    driver_name = btrim(coalesce(p_pickup->>'driver_name', '')),
    manifest_no = btrim(coalesce(p_pickup->>'manifest_no', '')),
    note = btrim(coalesce(p_pickup->>'note', '')),
    licence_reason = v_reason,
    signed_forms = v_forms,
    form_id = v_form_id,
    updated_by = auth.uid(),
    updated_at = case when v_exists then clock_timestamp() else created_at end
  where id = p_id;

  delete from public.waste_pickup_lines where pickup_id = p_id;
  insert into public.waste_pickup_lines (pickup_id, waste_type, quantity, unit)
  select p_id, l->>'waste_type', (l->>'quantity')::numeric, l->>'unit'
  from jsonb_array_elements(v_lines) l;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  select auth.uid(), case when v_exists then 'update' else 'insert' end, 'waste_pickups', p_id,
         jsonb_build_object('old', v_before, 'new', to_jsonb(w) || jsonb_build_object('lines', v_lines))
  from public.waste_pickups w where w.id = p_id;
  return p_id;
end;
$$;

create or replace function public.fn_cancel_waste_pickup(
  p_id uuid, p_seen timestamptz, p_reason text
) returns void language plpgsql security definer set search_path = public as $$
declare v public.waste_pickups%rowtype;
begin
  if not public.fn_can('waste.edit') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 1 and 1000 then
    raise exception 'WASTE_REASON: say why';
  end if;
  select * into v from public.waste_pickups where id = p_id for update;
  if not found then raise exception 'NOT_FOUND: pickup missing'; end if;
  if v.cancelled_at is not null then raise exception 'WASTE_CANCELLED: cancelled'; end if;
  if v.updated_at is distinct from p_seen then
    raise exception 'WASTE_CHANGED: changed since it was opened';
  end if;
  update public.waste_pickups
  set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = btrim(p_reason),
      updated_by = auth.uid(), updated_at = clock_timestamp()
  where id = p_id;
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), 'cancel', 'waste_pickups', p_id,
          jsonb_build_object('pickup_no', v.pickup_no, 'reason', btrim(p_reason)));
end;
$$;

-- ---------------------------------------------------------------- 3. pictures of the signed form
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('waste-forms', 'waste-forms', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy waste_forms_read on storage.objects
  for select to authenticated
  using (bucket_id = 'waste-forms' and public.fn_can('waste.view'));
create policy waste_forms_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'waste-forms' and public.fn_can('waste.edit'));
-- no policy for deleting: a picture taken off a pickup stays in the bucket

-- ---------------------------------------------------------------- 4. who may
with granted as (
  insert into public.profile_permissions (profile_id, permission, granted_at)
  select pp.profile_id, x.perm, now()
  from public.profile_permissions pp
  join public.profiles p on p.id = pp.profile_id and p.is_active and p.role = 'user'
  cross join (values ('waste.view'), ('waste.edit')) x (perm)
  where pp.permission = 'observations.edit'
  on conflict do nothing
  returning profile_id
)
insert into public.audit_log (action, entity, details, at)
select 'grant_waste', 'profile_permissions', jsonb_build_object('people', count(distinct profile_id)), now()
from granted having count(*) > 0;

revoke insert, update, delete on public.waste_pickups, public.waste_pickup_lines from anon, authenticated;
revoke all on public.waste_companies, public.waste_pickups, public.waste_pickup_lines from anon;
revoke all on function public.fn_waste_company_stamp() from public, anon, authenticated;
revoke all on function public.fn_save_waste_pickup(uuid, timestamptz, jsonb), public.fn_cancel_waste_pickup(uuid, timestamptz, text) from public, anon;
grant execute on function public.fn_save_waste_pickup(uuid, timestamptz, jsonb), public.fn_cancel_waste_pickup(uuid, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------- announce it
insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-24',
       'سجل المخلفات',
       E'• قسم جديد للمخلفات: سجّل كل عربية برقم تلقائي، بالمصنع والشركة والكميات وصورة النموذج الموقّع.\n• النماذج الشهرية التلاتة بتتجمع لوحدها من الرفعات، وبتتصدّر إكسل. كل وحدة بتتجمع لوحدها.\n• لو ترخيص الناقل منتهي، التطبيق بيحذّر وبيطلب السبب.\n• شريط الموبايل بقى 5 بنود، والباقي جوه "More".',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (select 1 from public.app_updates where title = 'سجل المخلفات');

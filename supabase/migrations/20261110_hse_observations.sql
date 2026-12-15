-- HSE observations: the walk-round report (HSE OBSERVATION report, one sheet per
-- finding) as kept on paper at Linkmisr — shift, date, factory, a numbered
-- report, a "before" photo and description, the immediate and corrective
-- action, an "after" photo once it is fixed, the risk rating, who must act, and
-- who it is distributed to.
--
-- Risk is scored on a 3 x 3 matrix (likelihood x severity, each 1..3). The level
-- is a generated column so it can never disagree with the two inputs:
--   1-2 low · 3-4 medium · 6-9 high.
--
-- Photos live in a PRIVATE bucket and are read through signed URLs, so a hazard
-- photo is never reachable by someone who cannot see the observation.
--
-- Safe to run more than once. Applied to the live project on 2026-12-15.

-- ---------------------------------------------------------------- table
create table if not exists public.hse_observations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles (id) default auth.uid(),
  updated_by uuid references public.profiles (id),
  -- who walked it, for a shared login (the personal name chosen at sign-in)
  observer_name text not null default '',

  -- numbering: <seq> / <factory> / <year>, assigned once on insert
  obs_year int not null default 0,
  seq int not null default 0,
  report_no text not null default '',

  observed_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  shift text not null default 'first' check (shift in ('first', 'second', 'third')),
  factory text not null default '' check (char_length(factory) <= 40),
  location text not null default '' check (char_length(location) <= 300),

  description text not null check (char_length(btrim(description)) between 1 and 4000),
  immediate_action text not null default '' check (char_length(immediate_action) <= 4000),
  corrective_action text not null default '' check (char_length(corrective_action) <= 4000),

  likelihood int not null default 2 check (likelihood between 1 and 3),
  severity int not null default 2 check (severity between 1 and 3),
  risk_score int generated always as (likelihood * severity) stored,
  risk_level text generated always as (
    case when likelihood * severity >= 6 then 'high'
         when likelihood * severity >= 3 then 'medium'
         else 'low' end
  ) stored,

  responsible text not null default '' check (char_length(responsible) <= 300),
  due_date date,
  distribution text[] not null default '{}' check (cardinality(distribution) <= 20),

  status text not null default 'open' check (status in ('open', 'closed')),
  closed_on date,
  closed_by uuid references public.profiles (id),
  after_location text not null default '' check (char_length(after_location) <= 300),
  after_description text not null default '' check (char_length(after_description) <= 4000),
  after_likelihood int check (after_likelihood between 1 and 3),
  after_severity int check (after_severity between 1 and 3),

  -- storage object paths inside the observation-photos bucket
  before_photos text[] not null default '{}' check (cardinality(before_photos) <= 4),
  after_photos text[] not null default '{}' check (cardinality(after_photos) <= 4),

  -- a closed observation says when, and says what was done
  constraint hse_obs_closed_complete check (
    status = 'open'
    or (closed_on is not null and char_length(btrim(corrective_action)) > 0)
  ),
  constraint hse_obs_after_rating_pair check (
    (after_likelihood is null) = (after_severity is null)
  )
);

create unique index if not exists hse_observations_number_uq
  on public.hse_observations (factory, obs_year, seq);
create index if not exists hse_observations_observed_on_idx
  on public.hse_observations (observed_on desc);
create index if not exists hse_observations_status_idx
  on public.hse_observations (status, risk_level);

-- ---------------------------------------------------------------- numbering + stamps
create or replace function public.fn_hse_observation_stamp()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.obs_year := extract(year from new.observed_on)::int;
    -- one number sequence per factory per year; the lock keeps two people
    -- saving at the same moment from getting the same number
    perform pg_advisory_xact_lock(hashtext('hse_obs:' || new.factory || ':' || new.obs_year));
    select coalesce(max(seq), 0) + 1 into new.seq
    from public.hse_observations
    where factory = new.factory and obs_year = new.obs_year;
    new.report_no := new.seq || ' / ' || coalesce(nullif(new.factory, ''), '-') || ' / ' || new.obs_year;
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  else
    -- the number is the document's identity: it never changes after issue
    new.obs_year := old.obs_year;
    new.seq := old.seq;
    new.report_no := old.report_no;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.observer_name := old.observer_name;
  end if;

  new.updated_at := now();
  new.updated_by := auth.uid();

  if new.status = 'closed' and (tg_op = 'INSERT' or old.status is distinct from 'closed') then
    new.closed_by := auth.uid();
  elsif new.status = 'closed' then
    new.closed_by := old.closed_by;
  else
    new.closed_on := null;
    new.closed_by := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_hse_observation_stamp on public.hse_observations;
create trigger trg_hse_observation_stamp
  before insert or update on public.hse_observations
  for each row execute function public.fn_hse_observation_stamp();

-- ---------------------------------------------------------------- audit trail
create or replace function public.fn_hse_observation_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_row public.hse_observations;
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
  values (
    v_action,
    'hse_observation',
    v_row.id,
    auth.uid(),
    jsonb_build_object(
      'report_no', v_row.report_no,
      'status', v_row.status,
      'risk_level', v_row.risk_level
    )
  );
  return null;
end;
$$;

drop trigger if exists trg_hse_observation_audit on public.hse_observations;
create trigger trg_hse_observation_audit
  after insert or update or delete on public.hse_observations
  for each row execute function public.fn_hse_observation_audit();

revoke all on function public.fn_hse_observation_stamp() from public, anon;
revoke all on function public.fn_hse_observation_audit() from public, anon;
-- trigger functions only: nobody needs to call them through the API
revoke all on function public.fn_hse_observation_stamp() from authenticated;
revoke all on function public.fn_hse_observation_audit() from authenticated;

-- ---------------------------------------------------------------- row level security
alter table public.hse_observations enable row level security;

drop policy if exists hse_observations_select on public.hse_observations;
create policy hse_observations_select on public.hse_observations
  for select to authenticated
  using (public.fn_can('observations.view'));

drop policy if exists hse_observations_insert on public.hse_observations;
create policy hse_observations_insert on public.hse_observations
  for insert to authenticated
  with check (public.fn_can('observations.edit'));

drop policy if exists hse_observations_update on public.hse_observations;
create policy hse_observations_update on public.hse_observations
  for update to authenticated
  using (public.fn_can('observations.edit'))
  with check (public.fn_can('observations.edit'));

-- a safety record is deleted by an administrator only
drop policy if exists hse_observations_delete on public.hse_observations;
create policy hse_observations_delete on public.hse_observations
  for delete to authenticated
  using (public.fn_is_admin());

-- ---------------------------------------------------------------- photos bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('observation-photos', 'observation-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists observation_photos_read on storage.objects;
create policy observation_photos_read on storage.objects
  for select to authenticated
  using (bucket_id = 'observation-photos' and public.fn_can('observations.view'));

drop policy if exists observation_photos_upload on storage.objects;
create policy observation_photos_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'observation-photos' and public.fn_can('observations.edit'));

drop policy if exists observation_photos_delete on storage.objects;
create policy observation_photos_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'observation-photos' and public.fn_can('observations.edit'));

-- ---------------------------------------------------------------- announce it
insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-11-10',
       'ملاحظات السلامة (HSE Observations)',
       E'• تبويب جديد "Observations" لتسجيل ملاحظة السلامة: الوردية والتاريخ والمصنع والمكان ورقم تقرير تلقائي.\n• صور قبل الإجراء التصحيحي وبعده (لحد 4 صور لكل جانب).\n• مصفوفة خطورة 3×3 (الاحتمالية × الشدة) بتطلّع منخفض / متوسط / عالي تلقائيًا.\n• الإجراء الفوري والتصحيحي والمسؤول عن التنفيذ وتاريخ الاستحقاق وقائمة التوزيع.\n• تصدير التقرير PDF أو Excel بنفس شكل فورم HSE OBSERVATION، وتصدير السجل كله Excel.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (
  select 1 from public.app_updates where title = 'ملاحظات السلامة (HSE Observations)'
);

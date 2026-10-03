-- Risk assessments: the hazard register behind a job.
--
-- A register is a document (who assessed it, when, for which project) plus its
-- rows. Each row is one hazard on one task, scored twice on the 5x5 matrix:
-- once as found, once after the listed controls are in place. Likelihood and
-- severity are the inputs; the rating is their product, so it is a generated
-- column and cannot drift out of step with them.
--
-- Everything carries an Arabic twin, because the crews read the Arabic column
-- and the client files the English one.

create table if not exists public.risk_assessments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  doc_no bigint generated always as identity,
  title text not null,
  title_ar text not null default '',
  project_name text not null default '',
  location text not null default '',
  assessed_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  assessed_by uuid references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  -- the standing register, copied to start a job-specific one
  is_template boolean not null default false,
  note text
);

create table if not exists public.risk_assessment_rows (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  assessment_id uuid not null references public.risk_assessments (id) on delete cascade,
  sort_order int not null default 0,
  ref_no text not null default '',
  task text not null default '',
  task_ar text not null default '',
  hazard text not null default '',
  hazard_ar text not null default '',
  risk text not null default '',
  risk_ar text not null default '',
  effect text not null default '',
  effect_ar text not null default '',
  initial_l int not null default 1 check (initial_l between 1 and 5),
  initial_s int not null default 1 check (initial_s between 1 and 5),
  residual_l int not null default 1 check (residual_l between 1 and 5),
  residual_s int not null default 1 check (residual_s between 1 and 5),
  initial_r int generated always as (initial_l * initial_s) stored,
  residual_r int generated always as (residual_l * residual_s) stored,
  controls text[] not null default '{}',
  controls_ar text[] not null default '{}'
);

create index if not exists idx_ra_rows_assessment
  on public.risk_assessment_rows (assessment_id, sort_order);

alter table public.risk_assessments enable row level security;
alter table public.risk_assessment_rows enable row level security;

-- Everyone who works in the app reads the register; supervisors own it.
create policy risk_assessments_select on public.risk_assessments
  for select to authenticated
  using (public.fn_current_role() in ('inspector', 'supervisor', 'storekeeper', 'admin'));

create policy risk_assessments_write on public.risk_assessments
  for all to authenticated
  using (public.fn_current_role() in ('supervisor', 'admin'))
  with check (public.fn_current_role() in ('supervisor', 'admin'));

create policy risk_assessment_rows_select on public.risk_assessment_rows
  for select to authenticated
  using (public.fn_current_role() in ('inspector', 'supervisor', 'storekeeper', 'admin'));

create policy risk_assessment_rows_write on public.risk_assessment_rows
  for all to authenticated
  using (public.fn_current_role() in ('supervisor', 'admin'))
  with check (public.fn_current_role() in ('supervisor', 'admin'));

-- Starting a job-specific assessment means copying the standing register and
-- then cutting it down, which is a great deal less work than typing 23 hazards.
create or replace function public.fn_copy_risk_assessment(
  p_source uuid,
  p_title text default null,
  p_project_name text default null,
  p_location text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  -- fn_current_role() is null for a caller with no profile, and `null not in
  -- (...)` is null rather than true, which would let that caller straight
  -- through. Compare against a non-null value.
  if coalesce(public.fn_current_role(), '') not in ('supervisor', 'admin') then
    raise exception 'not allowed';
  end if;

  insert into public.risk_assessments
    (title, title_ar, project_name, location, assessed_by, is_template, note)
  select coalesce(nullif(btrim(p_title), ''), s.title),
         s.title_ar,
         coalesce(p_project_name, s.project_name),
         coalesce(p_location, s.location),
         auth.uid(),
         false,
         s.note
  from public.risk_assessments s
  where s.id = p_source
  returning id into v_id;

  if v_id is null then
    raise exception 'assessment not found';
  end if;

  insert into public.risk_assessment_rows
    (assessment_id, sort_order, ref_no, task, task_ar, hazard, hazard_ar, risk, risk_ar,
     effect, effect_ar, initial_l, initial_s, residual_l, residual_s, controls, controls_ar)
  select v_id, r.sort_order, r.ref_no, r.task, r.task_ar, r.hazard, r.hazard_ar, r.risk, r.risk_ar,
         r.effect, r.effect_ar, r.initial_l, r.initial_s, r.residual_l, r.residual_s,
         r.controls, r.controls_ar
  from public.risk_assessment_rows r
  where r.assessment_id = p_source;

  return v_id;
end;
$$;

-- the default grants hand EXECUTE to anon as well, so take it back explicitly
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from public;
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from anon;
grant execute on function public.fn_copy_risk_assessment(uuid, text, text, text) to authenticated;

-- Main points, and the register behind the administrators' door.
--
-- A register reads as a numbered list of main points — "2. Lifting" — with the
-- hazards for each one underneath. Until now the main point was only a number
-- repeated on every row, so it could not be named, renamed or added to. Give it
-- a row of its own.

create table if not exists public.risk_assessment_sections (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  assessment_id uuid not null references public.risk_assessments (id) on delete cascade,
  sort_order int not null default 0,
  ref_no text not null default '',
  title text not null default '',
  title_ar text not null default ''
);

create index if not exists idx_ra_sections_assessment
  on public.risk_assessment_sections (assessment_id, sort_order);

alter table public.risk_assessment_sections enable row level security;

-- A hazard whose main point is deleted stays in the register, unfiled: losing a
-- dozen hazards to one mis-click is not something anyone can undo from here.
alter table public.risk_assessment_rows
  add column if not exists section_id uuid references public.risk_assessment_sections (id) on delete set null;

create index if not exists idx_ra_rows_section on public.risk_assessment_rows (section_id);

-- Backfill: every distinct task number already in the register becomes a main
-- point, named after the first activity filed under it. Rows that were never
-- numbered get one of their own rather than being lumped together.
with g as (
  select r.assessment_id,
         coalesce(nullif(btrim(r.ref_no), ''), '~' || r.sort_order) as grp,
         min(r.sort_order) as first_order
  from public.risk_assessment_rows r
  where r.section_id is null
  group by 1, 2
),
head as (
  select distinct on (g.assessment_id, g.grp)
         g.assessment_id, g.grp, g.first_order, r.ref_no, r.task, r.task_ar
  from g
  join public.risk_assessment_rows r
    on r.assessment_id = g.assessment_id
   and r.sort_order = g.first_order
   and coalesce(nullif(btrim(r.ref_no), ''), '~' || r.sort_order) = g.grp
  order by g.assessment_id, g.grp, r.id
),
made as (
  insert into public.risk_assessment_sections (assessment_id, sort_order, ref_no, title, title_ar)
  select assessment_id, first_order, ref_no, task, task_ar from head
  returning id, assessment_id, sort_order
)
update public.risk_assessment_rows r
set section_id = made.id
from made
where r.assessment_id = made.assessment_id
  and r.section_id is null
  and coalesce(nullif(btrim(r.ref_no), ''), '~' || r.sort_order) = (
    select h.grp from head h
    where h.assessment_id = made.assessment_id and h.first_order = made.sort_order
    limit 1
  );

-- The register is administrators-only now, same as the store.
alter policy risk_assessments_select on public.risk_assessments
  using (public.fn_current_role() = 'admin');

alter policy risk_assessments_write on public.risk_assessments
  using (public.fn_current_role() = 'admin')
  with check (public.fn_current_role() = 'admin');

alter policy risk_assessment_rows_select on public.risk_assessment_rows
  using (public.fn_current_role() = 'admin');

alter policy risk_assessment_rows_write on public.risk_assessment_rows
  using (public.fn_current_role() = 'admin')
  with check (public.fn_current_role() = 'admin');

create policy risk_assessment_sections_select on public.risk_assessment_sections
  for select to authenticated
  using (public.fn_current_role() = 'admin');

create policy risk_assessment_sections_write on public.risk_assessment_sections
  for all to authenticated
  using (public.fn_current_role() = 'admin')
  with check (public.fn_current_role() = 'admin');

-- A copy has to carry the main points across as well, and the hazards have to
-- land under the copy's own sections rather than pointing back at the original.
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
  v_section public.risk_assessment_sections%rowtype;
  v_new_section uuid;
  v_map jsonb := '{}'::jsonb;
begin
  if coalesce(public.fn_current_role(), '') <> 'admin' then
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

  for v_section in
    select * from public.risk_assessment_sections
    where assessment_id = p_source order by sort_order, created_at
  loop
    insert into public.risk_assessment_sections
      (assessment_id, sort_order, ref_no, title, title_ar)
    values (v_id, v_section.sort_order, v_section.ref_no, v_section.title, v_section.title_ar)
    returning id into v_new_section;
    v_map := v_map || jsonb_build_object(v_section.id::text, v_new_section::text);
  end loop;

  insert into public.risk_assessment_rows
    (assessment_id, section_id, sort_order, ref_no, task, task_ar, hazard, hazard_ar,
     risk, risk_ar, effect, effect_ar, initial_l, initial_s, residual_l, residual_s,
     controls, controls_ar)
  select v_id,
         (v_map ->> r.section_id::text)::uuid,
         r.sort_order, r.ref_no, r.task, r.task_ar, r.hazard, r.hazard_ar, r.risk, r.risk_ar,
         r.effect, r.effect_ar, r.initial_l, r.initial_s, r.residual_l, r.residual_s,
         r.controls, r.controls_ar
  from public.risk_assessment_rows r
  where r.assessment_id = p_source;

  return v_id;
end;
$$;

revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from public;
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from anon;
grant execute on function public.fn_copy_risk_assessment(uuid, text, text, text) to authenticated;

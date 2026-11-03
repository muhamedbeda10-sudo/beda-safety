-- All the risk-register database changes from November 2026, in order, in one
-- file to paste into the Supabase SQL editor (project: beda-safety). Each part
-- is safe to run again; running the whole file twice changes nothing.
-- The same SQL lives in supabase/migrations/ as three separate files.

-- =====================================================================
-- 20261101_risk_category_control_types.sql
-- =====================================================================

-- The two columns of the company form (F-HSE-01-01) the register did not carry.
--
-- Risk category: what a hazard touches — S safety, H health, E environment,
-- L legal requirements. A hazard can touch more than one, so it is a set.
--
-- Control type: where each control measure sits in the hierarchy — G elimination,
-- H substitution, I isolation, J engineering, K administrative, L PPE. It lines
-- up with the control measures by position: control_types[i] is the type of
-- controls[i] (and of controls_ar[i], its translation). One measure can be more
-- than one type ("K" and "H"), so each entry is a run of letters, e.g. 'KH'.
--
-- Both start empty on the rows already in the register: a category nobody chose
-- is better left blank than guessed.

alter table public.risk_assessment_rows
  add column if not exists risk_category text[] not null default '{}',
  add column if not exists control_types text[] not null default '{}';

alter table public.risk_assessment_rows
  drop constraint if exists risk_assessment_rows_risk_category_check;
alter table public.risk_assessment_rows
  add constraint risk_assessment_rows_risk_category_check
  check (risk_category <@ array['S', 'H', 'E', 'L']::text[]);

-- every entry a run of the six letters (or empty, for a measure not typed yet)
create or replace function public.fn_valid_control_types(p text[])
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(bool_and(e is not null and e ~ '^[GHIJKL]*$'), true)
  from unnest(p) as e
$$;

alter table public.risk_assessment_rows
  drop constraint if exists risk_assessment_rows_control_types_check;
alter table public.risk_assessment_rows
  add constraint risk_assessment_rows_control_types_check
  check (public.fn_valid_control_types(control_types));

-- A copy has to carry the two new columns across with everything else.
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
  if not public.fn_can('risk.edit') then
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
     controls, controls_ar, risk_category, control_types)
  select v_id,
         (v_map ->> r.section_id::text)::uuid,
         r.sort_order, r.ref_no, r.task, r.task_ar, r.hazard, r.hazard_ar, r.risk, r.risk_ar,
         r.effect, r.effect_ar, r.initial_l, r.initial_s, r.residual_l, r.residual_s,
         r.controls, r.controls_ar, r.risk_category, r.control_types
  from public.risk_assessment_rows r
  where r.assessment_id = p_source;

  return v_id;
end;
$$;

revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from public;
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from anon;
grant execute on function public.fn_copy_risk_assessment(uuid, text, text, text) to authenticated;

-- =====================================================================
-- 20261103_risk_section_enabled.sql
-- =====================================================================

-- Switch a main point off without deleting it.
--
-- A job-specific assessment starts as a copy of the standing register, and most
-- jobs only touch some of its main points. Deleting the rest means retyping them
-- the next time they apply; switching them off keeps them, hazards and all, out
-- of the printed form, the Excel file and the ratings, and one tap brings them
-- back. Every main point starts switched on, so nothing already in the register
-- changes.
--
-- Run after 20261101_risk_category_control_types.sql: the copy function below
-- carries the columns that migration adds.

alter table public.risk_assessment_sections
  add column if not exists is_enabled boolean not null default true;

-- A copy keeps each main point switched the way it was in the original.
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
  if not public.fn_can('risk.edit') then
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
      (assessment_id, sort_order, ref_no, title, title_ar, is_enabled)
    values (v_id, v_section.sort_order, v_section.ref_no, v_section.title, v_section.title_ar,
            v_section.is_enabled)
    returning id into v_new_section;
    v_map := v_map || jsonb_build_object(v_section.id::text, v_new_section::text);
  end loop;

  insert into public.risk_assessment_rows
    (assessment_id, section_id, sort_order, ref_no, task, task_ar, hazard, hazard_ar,
     risk, risk_ar, effect, effect_ar, initial_l, initial_s, residual_l, residual_s,
     controls, controls_ar, risk_category, control_types)
  select v_id,
         (v_map ->> r.section_id::text)::uuid,
         r.sort_order, r.ref_no, r.task, r.task_ar, r.hazard, r.hazard_ar, r.risk, r.risk_ar,
         r.effect, r.effect_ar, r.initial_l, r.initial_s, r.residual_l, r.residual_s,
         r.controls, r.controls_ar, r.risk_category, r.control_types
  from public.risk_assessment_rows r
  where r.assessment_id = p_source;

  return v_id;
end;
$$;

revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from public;
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from anon;
grant execute on function public.fn_copy_risk_assessment(uuid, text, text, text) to authenticated;

-- =====================================================================
-- 20261104_risk_row_enabled.sql
-- =====================================================================

-- Switch a single hazard off without deleting it.
--
-- The main-point switch takes a whole activity out of a job's assessment; this
-- one takes out a single hazard that does not apply on this job, while the rest
-- of its main point stays in. A switched-off hazard is kept in the register but
-- left out of the printed form, the Excel file and the ratings. Every hazard
-- starts switched on.
--
-- Run after 20261103_risk_section_enabled.sql.

alter table public.risk_assessment_rows
  add column if not exists is_enabled boolean not null default true;

-- A copy keeps each hazard switched the way it was in the original.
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
  if not public.fn_can('risk.edit') then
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
      (assessment_id, sort_order, ref_no, title, title_ar, is_enabled)
    values (v_id, v_section.sort_order, v_section.ref_no, v_section.title, v_section.title_ar,
            v_section.is_enabled)
    returning id into v_new_section;
    v_map := v_map || jsonb_build_object(v_section.id::text, v_new_section::text);
  end loop;

  insert into public.risk_assessment_rows
    (assessment_id, section_id, sort_order, ref_no, task, task_ar, hazard, hazard_ar,
     risk, risk_ar, effect, effect_ar, initial_l, initial_s, residual_l, residual_s,
     controls, controls_ar, risk_category, control_types, is_enabled)
  select v_id,
         (v_map ->> r.section_id::text)::uuid,
         r.sort_order, r.ref_no, r.task, r.task_ar, r.hazard, r.hazard_ar, r.risk, r.risk_ar,
         r.effect, r.effect_ar, r.initial_l, r.initial_s, r.residual_l, r.residual_s,
         r.controls, r.controls_ar, r.risk_category, r.control_types, r.is_enabled
  from public.risk_assessment_rows r
  where r.assessment_id = p_source;

  return v_id;
end;
$$;

revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from public;
revoke all on function public.fn_copy_risk_assessment(uuid, text, text, text) from anon;
grant execute on function public.fn_copy_risk_assessment(uuid, text, text, text) to authenticated;

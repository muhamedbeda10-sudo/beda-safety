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

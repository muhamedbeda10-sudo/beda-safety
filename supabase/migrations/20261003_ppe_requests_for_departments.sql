-- A request is not always for one person. A department kits out a whole shift,
-- a factory takes a pallet of uniform — those have no single name to sign for
-- them, so the issue they produce has no employee either. The form also wants
-- two numbers off the paper: the production order on the header and the
-- operation number per line.
--
-- Applied as migrations `ppe_requests_target_columns`,
-- `ppe_issue_log_bulk_columns`, `ppe_request_lines_form_columns`,
-- `ppe_request_write_policies` and `ppe_raise_request_for_target`.
--
-- The two views are replaced in place with their new columns appended rather
-- than dropped and rebuilt: the app is live, and a dropped view is a hole for
-- however long the rebuild takes.

alter table public.ppe_issues alter column employee_id drop not null;

alter table public.ppe_requests add column if not exists target_kind text not null default 'employee';
alter table public.ppe_requests drop constraint if exists ppe_requests_target_kind_check;
alter table public.ppe_requests add constraint ppe_requests_target_kind_check
  check (target_kind in ('employee', 'department', 'factory'));

alter table public.ppe_requests add column if not exists production_order text not null default '';
alter table public.ppe_request_lines add column if not exists operation_no text not null default '';

-- A request must name whoever it is for: a person, a department, or a factory.
alter table public.ppe_requests drop constraint if exists ppe_requests_target_check;
alter table public.ppe_requests add constraint ppe_requests_target_check check (
  (target_kind = 'employee' and employee_id is not null)
  or (target_kind = 'department' and department <> '')
  or (target_kind = 'factory' and factory <> '')
);

-- The log keeps working when an issue has no one person behind it: the row
-- then reads as the department or factory it was charged to.
create or replace view public.v_ppe_issue_log
with (security_invoker = on) as
select
  l.id            as line_id,
  i.id            as issue_id,
  i.issued_at,
  e.id            as employee_id,
  coalesce(e.name, nullif(i.department, ''), nullif(i.factory, ''), '—') as employee_name,
  e.emp_code,
  coalesce(nullif(i.factory, ''), e.factory)        as factory,
  coalesce(nullif(i.department, ''), e.department)  as department,
  it.id           as item_id,
  it.name         as item_name,
  it.category,
  it.is_returnable,
  v.id            as variant_id,
  v.type_name,
  v.size_label,
  l.qty,
  coalesce(l.unit_price, v.unit_price)              as unit_price,
  (l.qty * coalesce(l.unit_price, v.unit_price))    as line_cost,
  (l.unit_price is null)                            as price_is_current,
  l.status,
  p.name          as issued_by_name,
  (e.id is null)  as is_bulk
from public.ppe_issue_lines l
join public.ppe_issues i on i.id = l.issue_id
left join public.employees e on e.id = i.employee_id
join public.ppe_variants v on v.id = l.ppe_variant_id
join public.ppe_items it on it.id = v.ppe_item_id
left join public.profiles p on p.id = i.issued_by;

-- Everything the printed F-ST-01-19 form needs.
create or replace view public.v_ppe_request_lines
with (security_invoker = on) as
select
  l.id            as line_id,
  q.id            as request_id,
  q.doc_no,
  q.status,
  q.requested_at,
  q.approved_at,
  q.done_at,
  q.department,
  q.factory,
  q.note          as request_note,
  q.reject_reason,
  e.id            as employee_id,
  e.name          as employee_name,
  it.id           as item_id,
  it.name         as item_name,
  it.category,
  v.id            as variant_id,
  v.type_name,
  v.size_label,
  v.unit_price,
  l.qty,
  (l.qty * v.unit_price) as line_cost,
  p.name          as requested_by_name,
  q.target_kind,
  q.production_order,
  coalesce(e.name, nullif(q.department, ''), nullif(q.factory, ''), '—') as target_name,
  it.unit,
  l.operation_no,
  l.note          as line_note,
  a.name          as approved_by_name
from public.ppe_request_lines l
join public.ppe_requests q on q.id = l.request_id
join public.ppe_variants v on v.id = l.ppe_variant_id
join public.ppe_items it on it.id = v.ppe_item_id
left join public.employees e on e.id = q.employee_id
left join public.profiles p on p.id = q.requested_by
left join public.profiles a on a.id = q.approved_by;

-- Editing a request is ordinary table work, guarded by policy rather than
-- wrapped in a function: a request can only be rewritten while it is still
-- waiting, and the status itself can only move through the lifecycle
-- functions, because the policy refuses any row that leaves 'pending'.
create policy ppe_requests_update_sk on public.ppe_requests
  for update to authenticated
  using (
    public.fn_current_role() = any (array['storekeeper', 'admin'])
    and status = 'pending'
  )
  with check (
    public.fn_current_role() = any (array['storekeeper', 'admin'])
    and status = 'pending'
  );

-- A done request wrote an issue and moved stock, so it stays. Anything else
-- can be thrown away; an approved one releases its hold as it goes.
create policy ppe_requests_delete_sk on public.ppe_requests
  for delete to authenticated
  using (
    public.fn_current_role() = any (array['storekeeper', 'admin'])
    and status <> 'done'
  );

create policy ppe_request_lines_write_sk on public.ppe_request_lines
  for all to authenticated
  using (
    public.fn_current_role() = any (array['storekeeper', 'admin'])
    and exists (
      select 1 from public.ppe_requests q
      where q.id = ppe_request_lines.request_id and q.status = 'pending'
    )
  )
  with check (
    public.fn_current_role() = any (array['storekeeper', 'admin'])
    and qty > 0
    and exists (
      select 1 from public.ppe_requests q
      where q.id = ppe_request_lines.request_id and q.status = 'pending'
    )
  );

-- Raise a request — for one person, a whole department, or a whole factory.
-- Nothing moves yet; this is the paper being filled in. Lines are inserted
-- here; changing them afterwards is a plain write, guarded by the policy above.
create or replace function public.fn_raise_ppe_request(
  p_lines jsonb,
  p_target_kind text default 'employee',
  p_employee_id uuid default null,
  p_department text default null,
  p_factory text default null,
  p_production_order text default null,
  p_note text default null
) returns uuid
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_req_id uuid;
  v_emp public.employees%rowtype;
  v_dept text := trim(coalesce(p_department, ''));
  v_fac text := trim(coalesce(p_factory, ''));
  v_line record;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to raise an issue request';
  end if;
  if p_target_kind not in ('employee', 'department', 'factory') then
    raise exception 'INVALID_INPUT: a request is for a person, a department or a factory';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'INVALID_LINES: nothing to request';
  end if;

  if p_target_kind = 'employee' then
    select * into v_emp from public.employees where id = p_employee_id and is_active;
    if not found then
      raise exception 'EMPLOYEE_NOT_FOUND: employee not found or inactive';
    end if;
    v_dept := coalesce(nullif(v_dept, ''), v_emp.department);
    v_fac := coalesce(nullif(v_fac, ''), v_emp.factory);
  elsif p_target_kind = 'department' and v_dept = '' then
    raise exception 'INVALID_INPUT: name the department the request is for';
  elsif p_target_kind = 'factory' and v_fac = '' then
    raise exception 'INVALID_INPUT: name the factory the request is for';
  end if;

  insert into public.ppe_requests
    (target_kind, employee_id, department, factory, production_order, requested_by, note)
  values (
    p_target_kind,
    case when p_target_kind = 'employee' then p_employee_id end,
    v_dept, v_fac,
    trim(coalesce(p_production_order, '')),
    auth.uid(),
    nullif(trim(coalesce(p_note, '')), '')
  )
  returning id into v_req_id;

  for v_line in
    select (l->>'ppe_variant_id')::uuid as variant_id,
           (l->>'qty')::int as qty,
           coalesce(l->>'operation_no', '') as operation_no,
           nullif(trim(coalesce(l->>'note', '')), '') as note
    from jsonb_array_elements(p_lines) l
  loop
    if v_line.qty is null or v_line.qty <= 0 then
      raise exception 'INVALID_QTY: quantity must be greater than zero';
    end if;
    if not exists (select 1 from public.ppe_variants where id = v_line.variant_id) then
      raise exception 'VARIANT_NOT_FOUND: item/type/size not found';
    end if;
    insert into public.ppe_request_lines (request_id, ppe_variant_id, qty, operation_no, note)
    values (v_req_id, v_line.variant_id, v_line.qty, v_line.operation_no, v_line.note);
  end loop;

  return v_req_id;
end;
$$;

revoke execute on function public.fn_raise_ppe_request(jsonb, text, uuid, text, text, text, text) from anon, public;
grant execute on function public.fn_raise_ppe_request(jsonb, text, uuid, text, text, text, text) to authenticated;

-- superseded by fn_raise_ppe_request, which can also target a department
revoke execute on function public.fn_create_ppe_request(uuid, jsonb, text, text) from authenticated, anon, public;

-- The PPE store, brought up to what the storekeeper's spreadsheets actually
-- hold: people with their uniform sizes and the factory they work in, and an
-- issue log that can be read back by factory, department, item and month.

-- --- people -----------------------------------------------------------------

-- Sizes belong to the person, not to the issue: they are what the storekeeper
-- looks up before pulling a garment off the shelf.
alter table public.employees add column if not exists factory text not null default '';
alter table public.employees add column if not exists job_title text not null default '';
alter table public.employees add column if not exists size_shirt text not null default '';
alter table public.employees add column if not exists size_trouser text not null default '';
alter table public.employees add column if not exists size_jeans text not null default '';
alter table public.employees add column if not exists size_shoe text not null default '';
alter table public.employees add column if not exists note text not null default '';

-- Most people on the sheets have no payroll number. Keep the code unique when
-- it is there, and simply absent when it is not.
alter table public.employees alter column emp_code drop not null;
alter table public.employees drop constraint if exists employees_emp_code_key;
create unique index if not exists employees_emp_code_uniq
  on public.employees (emp_code)
  where emp_code is not null and emp_code <> '';

create index if not exists employees_factory_idx on public.employees (factory);

-- --- issues -----------------------------------------------------------------

-- Where the person was working on the day they signed. People move between
-- factories; a slip has to keep reading the way it did when it was signed, and
-- the monthly report totals by the factory that was charged at the time.
alter table public.ppe_issues add column if not exists factory text not null default '';
alter table public.ppe_issues add column if not exists department text not null default '';

create index if not exists ppe_issues_issued_at_idx on public.ppe_issues (issued_at desc);

-- Stamp the two snapshots at issue time. Everything else is unchanged.
create or replace function public.fn_issue_ppe(
  p_employee_id uuid,
  p_lines jsonb,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_issue_id uuid;
  v_line record;
  v_available bigint;
  v_label text;
  v_emp public.employees%rowtype;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to issue PPE';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'INVALID_LINES: nothing to issue';
  end if;

  select * into v_emp from public.employees where id = p_employee_id and is_active;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND: employee not found or inactive';
  end if;

  insert into public.ppe_issues (employee_id, issued_by, note, factory, department)
  values (
    p_employee_id, auth.uid(), nullif(trim(coalesce(p_note, '')), ''),
    coalesce(v_emp.factory, ''), coalesce(v_emp.department, '')
  )
  returning id into v_issue_id;

  -- deterministic lock order prevents deadlocks between concurrent issues
  for v_line in
    select
      (l->>'ppe_variant_id')::uuid as variant_id,
      (l->>'qty')::int as qty
    from jsonb_array_elements(p_lines) l
    order by (l->>'ppe_variant_id')::uuid
  loop
    if v_line.qty is null or v_line.qty <= 0 then
      raise exception 'INVALID_QTY: quantity must be greater than zero';
    end if;

    perform 1 from public.ppe_variants where id = v_line.variant_id for update;
    if not found then
      raise exception 'VARIANT_NOT_FOUND: item/size not found';
    end if;

    select coalesce(sum(qty), 0) into v_available
    from public.stock_movements
    where ppe_variant_id = v_line.variant_id;

    if v_available < v_line.qty then
      select i.name || ' — ' || v.size_label into v_label
      from public.ppe_variants v join public.ppe_items i on i.id = v.ppe_item_id
      where v.id = v_line.variant_id;
      raise exception 'INSUFFICIENT_STOCK: not enough stock for (%) — available: %', v_label, v_available;
    end if;

    insert into public.ppe_issue_lines (issue_id, ppe_variant_id, qty)
    values (v_issue_id, v_line.variant_id, v_line.qty);

    insert into public.stock_movements
      (ppe_variant_id, movement_type, qty, done_by, ref_type, ref_id)
    values
      (v_line.variant_id, 'issue', -v_line.qty, auth.uid(), 'ppe_issue', v_issue_id);
  end loop;

  return v_issue_id;
end;
$$;

-- --- the issue log ----------------------------------------------------------

-- One row per line issued — the same shape as the monthly PPE sheets
-- (name, factory, department, item, date, quantity), so the report can group
-- by any of them without the page having to stitch four tables together.
create or replace view public.v_ppe_issue_log
with (security_invoker = on) as
select
  l.id            as line_id,
  i.id            as issue_id,
  i.issued_at,
  e.id            as employee_id,
  e.name          as employee_name,
  e.emp_code,
  coalesce(nullif(i.factory, ''), e.factory)        as factory,
  coalesce(nullif(i.department, ''), e.department)  as department,
  it.id           as item_id,
  it.name         as item_name,
  it.category,
  it.is_returnable,
  v.id            as variant_id,
  v.size_label,
  l.qty,
  l.status,
  p.name          as issued_by_name
from public.ppe_issue_lines l
join public.ppe_issues i on i.id = l.issue_id
join public.employees e on e.id = i.employee_id
join public.ppe_variants v on v.id = l.ppe_variant_id
join public.ppe_items it on it.id = v.ppe_item_id
left join public.profiles p on p.id = i.issued_by;

grant select on public.v_ppe_issue_log to authenticated;

-- Reading the issue log stays where writing to it is: the storekeeper role
-- and administrators. (Supervisors were briefly included here so they could
-- run the store report; the store is an administrator's section, so they are
-- not — applied as migration `store_admin_only_reads`.)
drop policy if exists ppe_issues_select_sk on public.ppe_issues;
create policy ppe_issues_select_sk on public.ppe_issues
  for select to authenticated
  using (public.fn_current_role() = any (array['storekeeper', 'admin']));

drop policy if exists ppe_issue_lines_select_sk on public.ppe_issue_lines;
create policy ppe_issue_lines_select_sk on public.ppe_issue_lines
  for select to authenticated
  using (public.fn_current_role() = any (array['storekeeper', 'admin']));

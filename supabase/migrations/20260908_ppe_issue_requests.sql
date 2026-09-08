-- طلب صرف. Nothing leaves the store without one now: raise it, approve it,
-- hand the goods over. Approve holds the stock — off the available figure,
-- still on the shelf — and only "done" takes it off the shelf and writes the
-- issue. Applied as migrations `ppe_issue_requests`, `ppe_request_lifecycle`
-- and `ppe_issue_log_costs`.

create table if not exists public.ppe_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  doc_no bigint generated always as identity,
  employee_id uuid references public.employees(id),
  department text not null default '',
  factory text not null default '',
  requested_by uuid not null references public.profiles(id),
  requested_at timestamptz not null default now(),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'done', 'rejected', 'cancelled')),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  done_by uuid references public.profiles(id),
  done_at timestamptz,
  issue_id uuid references public.ppe_issues(id),
  reject_reason text,
  note text
);

create table if not exists public.ppe_request_lines (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  request_id uuid not null references public.ppe_requests(id) on delete cascade,
  ppe_variant_id uuid not null references public.ppe_variants(id),
  qty int not null check (qty > 0),
  note text
);

create index if not exists ppe_requests_status_idx on public.ppe_requests (status, requested_at desc);
create index if not exists ppe_request_lines_request_idx on public.ppe_request_lines (request_id);

alter table public.ppe_requests enable row level security;
alter table public.ppe_request_lines enable row level security;

-- Read-only from the client; every write goes through the functions below, so
-- a status can never skip a step and stock can never be double-held.
drop policy if exists ppe_requests_select on public.ppe_requests;
create policy ppe_requests_select on public.ppe_requests
  for select to authenticated
  using (public.fn_current_role() = any (array['storekeeper', 'admin']));

drop policy if exists ppe_request_lines_select on public.ppe_request_lines;
create policy ppe_request_lines_select on public.ppe_request_lines
  for select to authenticated
  using (public.fn_current_role() = any (array['storekeeper', 'admin']));

-- The low-stock alarm watches what is actually free to give out, so a big
-- approved request raises it before the goods have even moved.
drop view if exists public.v_stock_levels;
create view public.v_stock_levels
with (security_invoker = on) as
select
  v.id                                   as variant_id,
  i.id                                   as item_id,
  i.name                                 as item_name,
  i.category,
  i.is_returnable,
  i.unit,
  i.is_active                            as item_active,
  v.type_name,
  v.size_label,
  v.sku,
  v.min_stock,
  v.unit_price,
  coalesce(m.total, 0)::int              as current_qty,
  coalesce(r.reserved, 0)::int           as reserved_qty,
  (coalesce(m.total, 0) - coalesce(r.reserved, 0))::int as available_qty,
  (coalesce(m.total, 0) - coalesce(r.reserved, 0)) < v.min_stock as below_min
from public.ppe_variants v
join public.ppe_items i on i.id = v.ppe_item_id
left join (
  select ppe_variant_id, sum(qty) as total
  from public.stock_movements group by ppe_variant_id
) m on m.ppe_variant_id = v.id
left join (
  select l.ppe_variant_id, sum(l.qty) as reserved
  from public.ppe_request_lines l
  join public.ppe_requests q on q.id = l.request_id
  where q.status = 'approved'
  group by l.ppe_variant_id
) r on r.ppe_variant_id = v.id;

grant select on public.v_stock_levels to authenticated;

-- One row per request line, with what it will cost at today's price.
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
  p.name          as requested_by_name
from public.ppe_request_lines l
join public.ppe_requests q on q.id = l.request_id
join public.ppe_variants v on v.id = l.ppe_variant_id
join public.ppe_items it on it.id = v.ppe_item_id
left join public.employees e on e.id = q.employee_id
left join public.profiles p on p.id = q.requested_by;

grant select on public.v_ppe_request_lines to authenticated;

-- The issue log now carries money. A line keeps the price it went out at; the
-- history imported from the sheets has none, so it falls back to the price on
-- the catalogue today — which means those three months start costing something
-- the moment prices are entered, and stop moving once real issues carry their
-- own snapshot.
drop view if exists public.v_ppe_issue_log;
create view public.v_ppe_issue_log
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
  v.type_name,
  v.size_label,
  l.qty,
  coalesce(l.unit_price, v.unit_price)              as unit_price,
  (l.qty * coalesce(l.unit_price, v.unit_price))    as line_cost,
  (l.unit_price is null)                            as price_is_current,
  l.status,
  p.name          as issued_by_name
from public.ppe_issue_lines l
join public.ppe_issues i on i.id = l.issue_id
join public.employees e on e.id = i.employee_id
join public.ppe_variants v on v.id = l.ppe_variant_id
join public.ppe_items it on it.id = v.ppe_item_id
left join public.profiles p on p.id = i.issued_by;

grant select on public.v_ppe_issue_log to authenticated;

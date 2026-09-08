-- Raise a request. Nothing moves yet; this is the paper being filled in.
create or replace function public.fn_create_ppe_request(
  p_employee_id uuid,
  p_lines jsonb,
  p_department text default null,
  p_note text default null
) returns uuid
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_req_id uuid;
  v_emp public.employees%rowtype;
  v_line record;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to raise an issue request';
  end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'INVALID_LINES: nothing to request';
  end if;

  select * into v_emp from public.employees where id = p_employee_id and is_active;
  if not found then
    raise exception 'EMPLOYEE_NOT_FOUND: employee not found or inactive';
  end if;

  insert into public.ppe_requests (employee_id, department, factory, requested_by, note)
  values (
    p_employee_id,
    coalesce(nullif(trim(coalesce(p_department, '')), ''), v_emp.department),
    coalesce(v_emp.factory, ''),
    auth.uid(),
    nullif(trim(coalesce(p_note, '')), '')
  )
  returning id into v_req_id;

  for v_line in
    select (l->>'ppe_variant_id')::uuid as variant_id, (l->>'qty')::int as qty
    from jsonb_array_elements(p_lines) l
  loop
    if v_line.qty is null or v_line.qty <= 0 then
      raise exception 'INVALID_QTY: quantity must be greater than zero';
    end if;
    if not exists (select 1 from public.ppe_variants where id = v_line.variant_id) then
      raise exception 'VARIANT_NOT_FOUND: item/type/size not found';
    end if;
    insert into public.ppe_request_lines (request_id, ppe_variant_id, qty)
    values (v_req_id, v_line.variant_id, v_line.qty);
  end loop;

  return v_req_id;
end;
$$;

-- Approve. The stock is now spoken for: it drops off the available figure but
-- stays on the shelf until the goods actually leave.
create or replace function public.fn_approve_ppe_request(p_request_id uuid)
returns void
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_status text;
  v_line record;
  v_available bigint;
  v_label text;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to approve an issue request';
  end if;

  select status into v_status from public.ppe_requests where id = p_request_id for update;
  if not found then
    raise exception 'NOT_FOUND: request not found';
  end if;
  if v_status <> 'pending' then
    raise exception 'BAD_STATUS: only a pending request can be approved';
  end if;

  -- deterministic lock order keeps concurrent approvals from deadlocking
  for v_line in
    select ppe_variant_id, sum(qty) as qty
    from public.ppe_request_lines where request_id = p_request_id
    group by ppe_variant_id order by ppe_variant_id
  loop
    perform 1 from public.ppe_variants where id = v_line.ppe_variant_id for update;

    select coalesce((select sum(qty) from public.stock_movements
                      where ppe_variant_id = v_line.ppe_variant_id), 0)
         - coalesce((select sum(l.qty) from public.ppe_request_lines l
                      join public.ppe_requests q on q.id = l.request_id
                      where l.ppe_variant_id = v_line.ppe_variant_id
                        and q.status = 'approved'), 0)
    into v_available;

    if v_available < v_line.qty then
      select i.name || ' — ' || nullif(v.type_name, '') || ' — ' || v.size_label into v_label
      from public.ppe_variants v join public.ppe_items i on i.id = v.ppe_item_id
      where v.id = v_line.ppe_variant_id;
      raise exception 'INSUFFICIENT_STOCK: not enough stock for (%) — available: %', v_label, v_available;
    end if;
  end loop;

  update public.ppe_requests
  set status = 'approved', approved_by = auth.uid(), approved_at = now()
  where id = p_request_id;
end;
$$;

-- Done. The goods leave: an issue is written, the stock comes off the shelf,
-- and each line keeps the price it went out at.
create or replace function public.fn_complete_ppe_request(p_request_id uuid)
returns uuid
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_req public.ppe_requests%rowtype;
  v_issue_id uuid;
  v_line record;
  v_on_hand bigint;
  v_label text;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to complete an issue request';
  end if;

  select * into v_req from public.ppe_requests where id = p_request_id for update;
  if not found then
    raise exception 'NOT_FOUND: request not found';
  end if;
  if v_req.status <> 'approved' then
    raise exception 'BAD_STATUS: only an approved request can be completed';
  end if;

  insert into public.ppe_issues (employee_id, issued_by, note, factory, department)
  values (
    v_req.employee_id, auth.uid(),
    coalesce(v_req.note, '') || case when v_req.note is null then '' else ' — ' end
      || 'Request #' || v_req.doc_no,
    v_req.factory, v_req.department
  )
  returning id into v_issue_id;

  for v_line in
    select l.ppe_variant_id, l.qty, v.unit_price
    from public.ppe_request_lines l
    join public.ppe_variants v on v.id = l.ppe_variant_id
    where l.request_id = p_request_id
    order by l.ppe_variant_id
  loop
    perform 1 from public.ppe_variants where id = v_line.ppe_variant_id for update;

    select coalesce(sum(qty), 0) into v_on_hand
    from public.stock_movements where ppe_variant_id = v_line.ppe_variant_id;

    if v_on_hand < v_line.qty then
      select i.name || ' — ' || v.size_label into v_label
      from public.ppe_variants v join public.ppe_items i on i.id = v.ppe_item_id
      where v.id = v_line.ppe_variant_id;
      raise exception 'INSUFFICIENT_STOCK: not enough stock for (%) — on hand: %', v_label, v_on_hand;
    end if;

    insert into public.ppe_issue_lines (issue_id, ppe_variant_id, qty, unit_price)
    values (v_issue_id, v_line.ppe_variant_id, v_line.qty, v_line.unit_price);

    insert into public.stock_movements
      (ppe_variant_id, movement_type, qty, done_by, ref_type, ref_id)
    values (v_line.ppe_variant_id, 'issue', -v_line.qty, auth.uid(), 'ppe_issue', v_issue_id);
  end loop;

  update public.ppe_requests
  set status = 'done', done_by = auth.uid(), done_at = now(), issue_id = v_issue_id
  where id = p_request_id;

  return v_issue_id;
end;
$$;

-- Reject a request that has not been approved, or cancel one that has — an
-- approved request holds stock, so releasing it is a deliberate act.
create or replace function public.fn_close_ppe_request(p_request_id uuid, p_reason text default null)
returns void
language plpgsql security definer
set search_path to 'public'
as $$
declare
  v_role text := public.fn_current_role();
  v_status text;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: no permission to close an issue request';
  end if;

  select status into v_status from public.ppe_requests where id = p_request_id for update;
  if not found then
    raise exception 'NOT_FOUND: request not found';
  end if;
  if v_status not in ('pending', 'approved') then
    raise exception 'BAD_STATUS: this request is already closed';
  end if;

  update public.ppe_requests
  set status = case when v_status = 'pending' then 'rejected' else 'cancelled' end,
      reject_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_request_id;
end;
$$;

revoke execute on function public.fn_create_ppe_request(uuid, jsonb, text, text) from anon, public;
revoke execute on function public.fn_approve_ppe_request(uuid) from anon, public;
revoke execute on function public.fn_complete_ppe_request(uuid) from anon, public;
revoke execute on function public.fn_close_ppe_request(uuid, text) from anon, public;
grant execute on function public.fn_create_ppe_request(uuid, jsonb, text, text) to authenticated;
grant execute on function public.fn_approve_ppe_request(uuid) to authenticated;
grant execute on function public.fn_complete_ppe_request(uuid) to authenticated;
grant execute on function public.fn_close_ppe_request(uuid, text) to authenticated;

-- Every issue goes through a request now, so the straight-to-issue call is
-- closed off. The function stays for the record it wrote.
revoke execute on function public.fn_issue_ppe(uuid, jsonb, text) from authenticated, anon, public;

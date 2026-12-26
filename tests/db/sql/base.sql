-- The tables and functions the app began with. They were made on the server before the
-- first file in supabase/migrations/, so no migration holds them; this is their shape
-- as those files found it. No rows. For the temporary test database only: never run it
-- anywhere else, and do not correct it when a rule changes; a rule changes in a migration.

create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now(), name text not null, role text not null check (role in ('inspector','storekeeper','admin')), is_active boolean not null default true);
create table public.audit_log (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), user_id uuid, action text not null, entity text not null, entity_id uuid, at timestamptz not null default now(), details jsonb);
create table public.equipment_types (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), name text not null, default_frequency text not null check (default_frequency in ('daily','weekly','monthly')), is_active boolean not null default true);
create table public.checklist_items (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), equipment_type_id uuid not null references public.equipment_types(id), item_text text not null, sort_order int not null default 0, is_active boolean not null default true);
create table public.equipment (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), equipment_type_id uuid not null references public.equipment_types(id), qr_code text not null unique, tag_number text not null unique, location text not null, frequency text not null check (frequency in ('daily','weekly','monthly')), next_due_date date not null, is_active boolean not null default true);
create table public.inspections (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), equipment_id uuid not null references public.equipment(id), inspector_id uuid not null references public.profiles(id), inspected_at timestamptz not null default now(), overall_result text not null check (overall_result in ('pass','fail')), note text);
create table public.inspection_answers (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), inspection_id uuid not null references public.inspections(id) on delete cascade, checklist_item_id uuid not null references public.checklist_items(id), item_text_snapshot text not null, result text not null check (result in ('ok','not_ok','na')), note text, photo_url text);
create table public.employees (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), emp_code text not null unique, name text not null, department text not null, is_active boolean not null default true);
create table public.ppe_items (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), name text not null, category text, is_returnable boolean not null default false, unit text not null default 'pcs', is_active boolean not null default true);
create table public.ppe_variants (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), ppe_item_id uuid not null references public.ppe_items(id), size_label text not null, sku text not null unique, min_stock int not null default 0 check (min_stock >= 0), unique (ppe_item_id, size_label));
create table public.ppe_issues (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), employee_id uuid not null references public.employees(id), issued_by uuid not null references public.profiles(id), issued_at timestamptz not null default now(), note text);
create table public.ppe_issue_lines (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), issue_id uuid not null references public.ppe_issues(id) on delete cascade, ppe_variant_id uuid not null references public.ppe_variants(id), qty int not null check (qty > 0), status text not null default 'issued' check (status in ('issued','returned','damaged','lost')), returned_at timestamptz);
create table public.stock_movements (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), ppe_variant_id uuid not null references public.ppe_variants(id), movement_type text not null check (movement_type in ('in','issue','return','adjust')), qty int not null check (qty <> 0), moved_at timestamptz not null default now(), done_by uuid not null references public.profiles(id), ref_type text, ref_id uuid, note text,
 constraint stock_movements_qty_sign check ((movement_type='in' and qty>0) or (movement_type='return' and qty>0) or (movement_type='issue' and qty<0) or (movement_type='adjust')));

create or replace function public.fn_current_role()
returns text
language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active;
$$;
create or replace function public.fn_handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles (id,name,role) values (new.id, coalesce(nullif(trim(new.raw_user_meta_data->>'name'),''), split_part(new.email,'@',1)),'inspector') on conflict (id) do nothing;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.fn_handle_new_user();
create or replace function public.fn_audit()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_details jsonb;
begin
  if tg_op = 'DELETE' then
    v_id := old.id;
    v_details := to_jsonb(old);
  elsif tg_op = 'UPDATE' then
    v_id := new.id;
    v_details := jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new));
  else
    v_id := new.id;
    v_details := to_jsonb(new);
  end if;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, v_id, v_details);

  return coalesce(new, old);
end;
$$;
create trigger audit_equipment_types after insert or update on public.equipment_types for each row execute function public.fn_audit();
create trigger audit_checklist_items after insert or update on public.checklist_items for each row execute function public.fn_audit();
create trigger audit_equipment after insert or update on public.equipment for each row execute function public.fn_audit();
create trigger audit_stock_movements after insert on public.stock_movements for each row execute function public.fn_audit();
create trigger audit_ppe_issues after insert on public.ppe_issues for each row execute function public.fn_audit();
create trigger audit_ppe_issue_lines after update on public.ppe_issue_lines for each row execute function public.fn_audit();
create trigger audit_profiles after update on public.profiles for each row execute function public.fn_audit();
create or replace function public.fn_guard_stock_nonnegative()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_total bigint;
begin
  -- serialize concurrent movements on this variant
  perform 1 from public.ppe_variants where id = new.ppe_variant_id for update;

  select coalesce(sum(qty), 0) into v_total
  from public.stock_movements
  where ppe_variant_id = new.ppe_variant_id;

  if v_total < 0 then
    raise exception 'STOCK_NEGATIVE: الرصيد غير كافٍ — العملية سترجع المخزون إلى قيمة سالبة'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;
create trigger trg_stock_nonnegative after insert on public.stock_movements for each row execute function public.fn_guard_stock_nonnegative();
create or replace function public.fn_block_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'IMMUTABLE: سجل حركات المخزون لا يمكن تعديله أو حذفه';
end;
$$;
create trigger trg_stock_movements_immutable before update or delete on public.stock_movements for each row execute function public.fn_block_mutation();
create view public.v_stock_levels with (security_invoker=true) as
select v.id as variant_id, i.id as item_id, i.name as item_name, i.category as category, i.is_returnable as is_returnable, i.unit as unit, i.is_active as item_active, v.size_label as size_label, v.sku as sku, v.min_stock as min_stock, coalesce(m.total,0)::int as current_qty, (coalesce(m.total,0) < v.min_stock) as below_min
from public.ppe_variants v join public.ppe_items i on i.id=v.ppe_item_id left join (select ppe_variant_id, sum(qty) as total from public.stock_movements group by ppe_variant_id) m on m.ppe_variant_id=v.id;
create or replace function public.fn_return_ppe_line(
  p_line_id uuid,
  p_status text
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := public.fn_current_role();
  v_line public.ppe_issue_lines%rowtype;
  v_returnable boolean;
begin
  if v_role is null or v_role not in ('storekeeper', 'admin') then
    raise exception 'FORBIDDEN: ليس لديك صلاحية تسجيل الإرجاع';
  end if;

  if p_status not in ('returned', 'damaged', 'lost') then
    raise exception 'INVALID_STATUS: حالة إرجاع غير صالحة';
  end if;

  select * into v_line
  from public.ppe_issue_lines
  where id = p_line_id
  for update;

  if not found then
    raise exception 'LINE_NOT_FOUND: سطر الصرف غير موجود';
  end if;

  if v_line.status <> 'issued' then
    raise exception 'ALREADY_CLOSED: هذا السطر تم إغلاقه من قبل';
  end if;

  select i.is_returnable into v_returnable
  from public.ppe_variants v
  join public.ppe_items i on i.id = v.ppe_item_id
  where v.id = v_line.ppe_variant_id;

  if not v_returnable then
    raise exception 'NOT_RETURNABLE: لا يمكن إرجاع صنف استهلاكي';
  end if;

  update public.ppe_issue_lines
  set status = p_status, returned_at = now()
  where id = p_line_id;

  -- only a good return goes back to stock; damaged/lost never do
  if p_status = 'returned' then
    insert into public.stock_movements
      (ppe_variant_id, movement_type, qty, done_by, ref_type, ref_id)
    values
      (v_line.ppe_variant_id, 'return', v_line.qty, auth.uid(), 'ppe_issue_line', p_line_id);
  end if;
end;
$$;
revoke execute on function public.fn_return_ppe_line(uuid,text) from anon, public;
grant execute on function public.fn_return_ppe_line(uuid,text) to authenticated;
revoke execute on function public.fn_audit() from anon, authenticated, public;
revoke execute on function public.fn_guard_stock_nonnegative() from anon, authenticated, public;
revoke execute on function public.fn_handle_new_user() from anon, authenticated, public;
revoke execute on function public.fn_block_mutation() from anon, authenticated, public;
revoke execute on function public.fn_current_role() from anon, public;
grant execute on function public.fn_current_role() to authenticated;

do $$ declare t text; begin
 foreach t in array array['profiles','audit_log','equipment_types','checklist_items','equipment','inspections','inspection_answers','employees','ppe_items','ppe_variants','ppe_issues','ppe_issue_lines','stock_movements'] loop execute format('alter table public.%I enable row level security',t); end loop;
 foreach t in array array['profiles','equipment_types','checklist_items','equipment','inspections','inspection_answers','employees','ppe_items','ppe_variants','stock_movements'] loop execute format('create policy %I on public.%I for select to authenticated using (true)',t||'_select',t); end loop;
 foreach t in array array['equipment_types','checklist_items','equipment'] loop
  execute format('create policy %I on public.%I for insert to authenticated with check (public.fn_current_role() = ''admin'')',t||'_insert_admin',t); end loop;
 foreach t in array array['profiles','equipment_types','checklist_items','equipment'] loop
  execute format('create policy %I on public.%I for update to authenticated using (public.fn_current_role() = ''admin'') with check (public.fn_current_role() = ''admin'')',t||'_update_admin',t); end loop;
 foreach t in array array['employees','ppe_items','ppe_variants'] loop
  execute format('create policy %I on public.%I for insert to authenticated with check (public.fn_current_role() in (''storekeeper'',''admin''))',t||'_insert_sk',t);
  execute format('create policy %I on public.%I for update to authenticated using (public.fn_current_role() in (''storekeeper'',''admin'')) with check (public.fn_current_role() in (''storekeeper'',''admin''))',t||'_update_sk',t); end loop;
 foreach t in array array['ppe_issues','ppe_issue_lines'] loop
  execute format('create policy %I on public.%I for select to authenticated using (public.fn_current_role() in (''storekeeper'',''admin''))',t||'_select_sk',t); end loop;
end $$;
create policy stock_movements_insert_sk on public.stock_movements for insert to authenticated with check (public.fn_current_role() in ('storekeeper','admin') and movement_type in ('in','adjust') and done_by=auth.uid());
create policy audit_log_select_admin on public.audit_log for select to authenticated using (public.fn_current_role()='admin');
insert into storage.buckets(id,name,public) values('inspection-photos','inspection-photos',true);
create policy inspection_photos_upload on storage.objects for insert to authenticated with check (bucket_id='inspection-photos' and public.fn_current_role() in ('inspector','admin'));

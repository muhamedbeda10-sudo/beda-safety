-- Permissions instead of job titles.
--
-- Four fixed job titles could never describe the people who actually use this:
-- the storekeeper who also walks the extinguisher round, the engineer who reads
-- the reports and nothing else. So there are now three roles and a list of
-- permissions:
--
--   owner  — one person. Only the owner makes or unmakes an administrator.
--   admin  — everything, and hands out permissions to ordinary people.
--   user   — exactly what an administrator has ticked, and nothing else.
--
-- An administrator cannot touch another administrator, or the owner. That is
-- the whole point of the owner existing.

create table if not exists public.profile_permissions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  permission text not null,
  granted_at timestamptz not null default now(),
  granted_by uuid references public.profiles (id),
  primary key (profile_id, permission)
);

create index if not exists idx_profile_permissions_profile
  on public.profile_permissions (profile_id);

alter table public.profile_permissions enable row level security;

create or replace function public.fn_is_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active and role = 'owner'
  );
$$;

create or replace function public.fn_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_active and role in ('owner', 'admin')
  );
$$;

-- The single question every policy and every function asks. An administrator
-- always answers yes, so a new permission needs no backfill for them.
-- users.manage is the exception: it is what being an administrator means, and
-- is never handed out.
create or replace function public.fn_can(p_permission text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles pr
    where pr.id = auth.uid()
      and pr.is_active
      and (
        pr.role in ('owner', 'admin')
        or (
          p_permission <> 'users.manage'
          and exists (
            select 1 from public.profile_permissions pp
            where pp.profile_id = pr.id and pp.permission = p_permission
          )
        )
      )
  );
$$;

-- Whether the caller may act on a profile that holds this role. Passed the old
-- role it says what may be touched; passed the new one, what it may become —
-- so an administrator can neither promote someone to administrator nor demote
-- one, and the owner's own row is out of reach entirely.
create or replace function public.fn_may_manage_role(p_role text)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when public.fn_is_owner() then true
    when public.fn_is_admin() then coalesce(p_role, 'user') = 'user'
    else false
  end;
$$;

revoke all on function public.fn_is_owner() from public, anon;
revoke all on function public.fn_is_admin() from public, anon;
revoke all on function public.fn_can(text) from public, anon;
revoke all on function public.fn_may_manage_role(text) from public, anon;
grant execute on function public.fn_is_owner() to authenticated;
grant execute on function public.fn_is_admin() to authenticated;
grant execute on function public.fn_can(text) to authenticated;
grant execute on function public.fn_may_manage_role(text) to authenticated;

create policy profile_permissions_select on public.profile_permissions
  for select to authenticated
  using (profile_id = auth.uid() or public.fn_is_admin());

create policy profile_permissions_write on public.profile_permissions
  for all to authenticated
  using (public.fn_may_manage_role((select pr.role from public.profiles pr where pr.id = profile_id)))
  with check (public.fn_may_manage_role((select pr.role from public.profiles pr where pr.id = profile_id)));

-- Carry the old job titles across as permissions so nobody loses access today.
insert into public.profile_permissions (profile_id, permission)
select p.id, x.perm
from public.profiles p
cross join lateral (
  select unnest(case p.role
    when 'inspector' then array['inspections.view', 'inspections.submit']
    when 'supervisor' then array['inspections.view', 'inspections.submit', 'inspections.edit',
                                 'equipment.manage', 'reports.view']
    when 'storekeeper' then array['store.view', 'store.request', 'store.approve', 'store.stock',
                                  'store.returns', 'store.catalogue', 'store.employees']
    else array[]::text[]
  end) as perm
) x
on conflict do nothing;

alter table public.profiles drop constraint if exists profiles_role_check;

update public.profiles set role = 'owner'
where id = (select u.id from auth.users u where lower(u.email) = 'muhamedbeda10@gmail.com');

update public.profiles set role = 'user'
where role in ('inspector', 'supervisor', 'storekeeper');

alter table public.profiles
  add constraint profiles_role_check check (role in ('owner', 'admin', 'user'));

-- A brand new sign-in starts with nothing until somebody says otherwise.
create or replace function public.fn_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    'user'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Swap the job-title guard inside every write function for the permission it
-- was standing in for. The guards are all one line and all the same shape, so
-- rewrite them in place rather than retyping a dozen function bodies and
-- risking a typo in a body nobody has read in months.
do $$
declare
  m record;
  v_oid oid;
  v_def text;
begin
  for m in
    select * from (values
      ('fn_approve_ppe_request',        'store.approve'),
      ('fn_close_ppe_request',          'store.approve'),
      ('fn_complete_ppe_request',       'store.approve'),
      ('fn_create_ppe_request',         'store.request'),
      ('fn_raise_ppe_request',          'store.request'),
      ('fn_issue_ppe',                  'store.approve'),
      ('fn_return_ppe_line',            'store.returns'),
      ('fn_delete_equipment',           'equipment.manage'),
      ('fn_delete_inspection',          'inspections.edit'),
      ('fn_update_inspection',          'inspections.edit'),
      ('fn_submit_inspection',          'inspections.submit'),
      ('fn_submit_simple_inspection',   'inspections.submit'),
      ('fn_submit_equipment_inspection','inspections.submit'),
      ('fn_copy_risk_assessment',       'risk.edit'),
      ('fn_set_member_password',        'users.manage'),
      ('fn_update_my_name',             'users.manage')
    ) as v(fname, perm)
  loop
    for v_oid in
      select p.oid from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
      where p.proname = m.fname
    loop
      v_def := pg_get_functiondef(v_oid);
      v_def := regexp_replace(
        v_def,
        'if v_role is null or v_role not in \([^)]*\) then',
        'if not public.fn_can(''' || m.perm || ''') then');
      v_def := replace(
        v_def,
        'coalesce(public.fn_current_role(), '''') <> ''admin''',
        'not public.fn_can(''' || m.perm || ''')');
      v_def := replace(
        v_def,
        'public.fn_current_role() <> ''admin''',
        'not public.fn_can(''' || m.perm || ''')');
      execute v_def;
    end loop;
  end loop;
end $$;

-- Every policy now asks for a permission rather than a job title. Reading the
-- inspection side is open to either the people who do the walking or the people
-- who only read the reports, because the report is built from the same rows.

alter policy app_updates_select on public.app_updates
  using (is_published or public.fn_can('updates.manage'));
alter policy app_updates_insert_admin on public.app_updates
  with check (public.fn_can('updates.manage'));
alter policy app_updates_update_admin on public.app_updates
  using (public.fn_can('updates.manage'))
  with check (public.fn_can('updates.manage'));
alter policy app_updates_delete_admin on public.app_updates
  using (public.fn_can('updates.manage'));

alter policy audit_log_select_admin on public.audit_log
  using (public.fn_is_admin());

alter policy checklist_items_select on public.checklist_items
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));
alter policy checklist_items_insert_admin on public.checklist_items
  with check (public.fn_can('equipment.manage'));
alter policy checklist_items_update_admin on public.checklist_items
  using (public.fn_can('equipment.manage'))
  with check (public.fn_can('equipment.manage'));

alter policy equipment_types_select on public.equipment_types
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));
alter policy equipment_types_insert_admin on public.equipment_types
  with check (public.fn_can('equipment.manage'));
alter policy equipment_types_update_admin on public.equipment_types
  using (public.fn_can('equipment.manage'))
  with check (public.fn_can('equipment.manage'));

alter policy equipment_select on public.equipment
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));
alter policy equipment_insert_staff on public.equipment
  with check (public.fn_can('equipment.manage'));
alter policy equipment_update_staff on public.equipment
  using (public.fn_can('equipment.manage'))
  with check (public.fn_can('equipment.manage'));

alter policy ecl_select on public.equipment_checklist_items
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));
alter policy ecl_write on public.equipment_checklist_items
  using (public.fn_can('equipment.manage'))
  with check (public.fn_can('equipment.manage'));

alter policy inspections_select on public.inspections
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));
alter policy inspection_answers_select on public.inspection_answers
  using (public.fn_can('inspections.view') or public.fn_can('reports.view'));

alter policy holidays_write on public.holidays
  using (public.fn_can('holidays.manage'))
  with check (public.fn_can('holidays.manage'));

alter policy employees_select on public.employees
  using (public.fn_can('store.view'));
alter policy employees_insert_sk on public.employees
  with check (public.fn_can('store.employees'));
alter policy employees_update_sk on public.employees
  using (public.fn_can('store.employees'))
  with check (public.fn_can('store.employees'));

alter policy ppe_items_select on public.ppe_items
  using (public.fn_can('store.view'));
alter policy ppe_items_insert_sk on public.ppe_items
  with check (public.fn_can('store.catalogue'));
alter policy ppe_items_update_sk on public.ppe_items
  using (public.fn_can('store.catalogue'))
  with check (public.fn_can('store.catalogue'));

alter policy ppe_variants_select on public.ppe_variants
  using (public.fn_can('store.view'));
alter policy ppe_variants_insert_sk on public.ppe_variants
  with check (public.fn_can('store.catalogue'));
alter policy ppe_variants_update_sk on public.ppe_variants
  using (public.fn_can('store.catalogue'))
  with check (public.fn_can('store.catalogue'));

alter policy ppe_issues_select_sk on public.ppe_issues
  using (public.fn_can('store.view'));
alter policy ppe_issue_lines_select_sk on public.ppe_issue_lines
  using (public.fn_can('store.view'));

alter policy ppe_requests_select on public.ppe_requests
  using (public.fn_can('store.view'));
alter policy ppe_requests_update_sk on public.ppe_requests
  using (public.fn_can('store.request') and status = 'pending')
  with check (public.fn_can('store.request') and status = 'pending');
alter policy ppe_requests_delete_sk on public.ppe_requests
  using (public.fn_can('store.request') and status <> 'done');

alter policy ppe_request_lines_select on public.ppe_request_lines
  using (public.fn_can('store.view'));
alter policy ppe_request_lines_write_sk on public.ppe_request_lines
  using (
    public.fn_can('store.request')
    and exists (select 1 from public.ppe_requests q
                where q.id = ppe_request_lines.request_id and q.status = 'pending')
  )
  with check (
    public.fn_can('store.request') and qty > 0
    and exists (select 1 from public.ppe_requests q
                where q.id = ppe_request_lines.request_id and q.status = 'pending')
  );

alter policy stock_movements_select on public.stock_movements
  using (public.fn_can('store.view'));
alter policy stock_movements_insert_sk on public.stock_movements
  with check (
    public.fn_can('store.stock')
    and movement_type in ('in', 'adjust')
    and done_by = auth.uid()
  );

alter policy risk_assessments_select on public.risk_assessments
  using (public.fn_can('risk.view'));
alter policy risk_assessments_write on public.risk_assessments
  using (public.fn_can('risk.edit'))
  with check (public.fn_can('risk.edit'));
alter policy risk_assessment_sections_select on public.risk_assessment_sections
  using (public.fn_can('risk.view'));
alter policy risk_assessment_sections_write on public.risk_assessment_sections
  using (public.fn_can('risk.edit'))
  with check (public.fn_can('risk.edit'));
alter policy risk_assessment_rows_select on public.risk_assessment_rows
  using (public.fn_can('risk.view'));
alter policy risk_assessment_rows_write on public.risk_assessment_rows
  using (public.fn_can('risk.edit'))
  with check (public.fn_can('risk.edit'));

-- A shared login's personal passwords are a way into that account. Letting any
-- administrator set one on the owner's account would hand them the owner's
-- session, so the same rule applies here as everywhere else.
alter policy profile_members_write on public.profile_members
  using (public.fn_may_manage_role((select pr.role from public.profiles pr where pr.id = profile_id)))
  with check (public.fn_may_manage_role((select pr.role from public.profiles pr where pr.id = profile_id)));

do $$
declare v_oid oid; v_def text;
begin
  for v_oid in
    select p.oid from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public'
    where p.proname = 'fn_set_member_password'
  loop
    v_def := pg_get_functiondef(v_oid);
    v_def := replace(
      v_def,
      'if not public.fn_can(''users.manage'') then',
      'if not public.fn_may_manage_role((' ||
      'select pr.role from public.profiles pr ' ||
      'join public.profile_members m on m.profile_id = pr.id ' ||
      'where m.id = p_member_id)) then');
    execute v_def;
  end loop;
end $$;

-- An administrator may only reach rows that are, and stay, ordinary users; the
-- owner reaches everything. So no administrator can promote anyone to
-- administrator, demote one, or deactivate another.
alter policy profiles_update_admin on public.profiles
  using (public.fn_may_manage_role(role))
  with check (public.fn_may_manage_role(role));

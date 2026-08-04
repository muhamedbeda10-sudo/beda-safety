-- Role model rework:
--   inspector  -> inspect only (scan + submit); no equipment/QR management
--   supervisor -> adds/edits equipment, creates QR labels, curates the log
--   admin      -> everything (accounts, names, roles)
-- Enforced server-side (RLS + function role checks), not just in the UI.
-- (Full SQL applied to the project as migration `supervisor_role_and_permissions`;
--  see that migration in Supabase for the complete definitions.)

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('inspector', 'supervisor', 'storekeeper', 'admin'));

drop policy if exists equipment_insert_staff on public.equipment;
drop policy if exists equipment_update_staff on public.equipment;

create policy equipment_insert_staff on public.equipment
  for insert to authenticated
  with check (public.fn_current_role() in ('supervisor', 'admin'));

create policy equipment_update_staff on public.equipment
  for update to authenticated
  using (public.fn_current_role() in ('supervisor', 'admin'))
  with check (public.fn_current_role() in ('supervisor', 'admin'));

drop policy if exists ecl_write on public.equipment_checklist_items;
create policy ecl_write on public.equipment_checklist_items
  for all to authenticated
  using (public.fn_current_role() in ('supervisor', 'admin'))
  with check (public.fn_current_role() in ('supervisor', 'admin'));

-- fn_submit_equipment_inspection: allowed roles -> inspector/supervisor/admin
-- fn_update_inspection, fn_delete_inspection: allowed roles -> supervisor/admin
-- fn_update_my_name: allowed role -> admin only

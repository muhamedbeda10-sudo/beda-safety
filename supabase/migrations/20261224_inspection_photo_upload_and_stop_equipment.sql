-- Two repairs asked for by the owner on 2026-12-24.
--
-- 1. The photo of an inspection. The upload rule still named the old job titles
--    (inspector, supervisor, admin), which are gone since 20261004_permissions,
--    so everyone but an admin was refused, the owner included. Whoever may save
--    an inspection may now upload its photo. Nothing else about photos changes.
--
-- 2. Deleting a unit. It removed the unit with all its inspections for good.
--    Master data is stopped, not deleted, so the function now stops the unit and
--    leaves its inspections, answers and checklist. The screen no longer calls
--    it; the name stays for phones that still have the old screen open. The
--    permission it asks for (equipment.manage) and its grants are unchanged.
--
-- A stopped unit keeps its code and QR value, so a new unit cannot take them.
--
-- No existing row is changed. It works with the screens before and after it.
--
-- To go back:
--   alter policy inspection_photos_upload on storage.objects
--     with check (bucket_id = 'inspection-photos'
--       and public.fn_current_role() = any (array['inspector', 'supervisor', 'admin']));
--   and, for the function, its body in 20260805_delete_equipment.sql with the
--   guard `if not public.fn_can('equipment.manage') then`, and
--   comment on function public.fn_delete_equipment(uuid) is null;
--   That brings back deleting for good.

alter policy inspection_photos_upload on storage.objects
  with check (bucket_id = 'inspection-photos' and public.fn_can('inspections.submit'));

create or replace function public.fn_delete_equipment(p_equipment_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.fn_can('equipment.manage') then
    raise exception 'FORBIDDEN: not allowed';
  end if;

  if not exists (select 1 from public.equipment where id = p_equipment_id) then
    raise exception 'NOT_FOUND: equipment missing';
  end if;

  -- a unit already stopped is left as it is, with no second line in the audit log
  update public.equipment
  set is_active = false
  where id = p_equipment_id and is_active;
end;
$$;

comment on function public.fn_delete_equipment(uuid) is
  'Stops the unit (is_active = false) and keeps its history. It does not delete.';

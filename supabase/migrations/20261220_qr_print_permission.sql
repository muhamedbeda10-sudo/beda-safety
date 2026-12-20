-- Printing QR labels becomes its own permission: equipment.print_labels.
--
-- Until now it rode on equipment.manage, so the only way to let someone print
-- a sheet of stickers was to also let them add, edit, deactivate and delete
-- units. Now the two are ticked separately on the Users page.
--
-- Printing writes nothing: the label pages only read public.equipment, which
-- inspections.view already opens (and the app ticks inspections.view with
-- this one). So no policy or function changes — only the backfill below.
--
-- Everyone who manages equipment today keeps printing tomorrow. Owners and
-- administrators pass fn_can() for every permission and need no row.

insert into public.profile_permissions (profile_id, permission, granted_by)
select pp.profile_id, 'equipment.print_labels', pp.granted_by
from public.profile_permissions pp
where pp.permission = 'equipment.manage'
on conflict (profile_id, permission) do nothing;

-- Supervisors and admins can permanently delete an equipment unit together
-- with its whole history (inspections, answers, checklist items), freeing its
-- code and QR value for reuse.
create or replace function public.fn_delete_equipment(p_equipment_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_role text := public.fn_current_role();
begin
  if v_role is null or v_role not in ('supervisor', 'admin') then
    raise exception 'FORBIDDEN: not allowed';
  end if;

  delete from public.inspection_answers
  where inspection_id in (select id from public.inspections where equipment_id = p_equipment_id);
  delete from public.inspections where equipment_id = p_equipment_id;
  delete from public.equipment_checklist_items where equipment_id = p_equipment_id;
  delete from public.equipment where id = p_equipment_id;
  if not found then
    raise exception 'NOT_FOUND: equipment missing';
  end if;
end;
$$;

revoke execute on function public.fn_delete_equipment(uuid) from anon, public;
grant execute on function public.fn_delete_equipment(uuid) to authenticated;

-- When an inspection is deleted, the audit log keeps who deleted it and when,
-- with the inspection's own row. The answers of its checklist are not kept.
--
-- Recording only: who may delete stays as it is, and fn_delete_inspection is
-- not touched. The trigger stands on the table, so a delete that comes by any
-- other way is recorded too (user_id is empty when no account was signed in).
-- If the line cannot be written, the delete does not go through either.
-- The account's name is kept beside its id: an account that never inspected
-- can be removed, and the line has to say who it was afterwards.
-- No existing row is changed. Inspections deleted before this are not in the log.
--
-- To go back:
--   drop trigger trg_inspection_delete_log on public.inspections;
--   drop function public.fn_inspection_delete_log();

-- a save that is under way is not made to wait long: this gives up instead
set local lock_timeout = '5s';

create or replace function public.fn_inspection_delete_log()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.audit_log (user_id, action, entity, entity_id, details)
  values (
    auth.uid(), 'delete', 'inspections', old.id,
    to_jsonb(old) || jsonb_build_object(
      'deleted_by_name', (select name from public.profiles where id = auth.uid())
    )
  );
  return null;
end;
$$;

revoke all on function public.fn_inspection_delete_log() from public, anon, authenticated;

drop trigger if exists trg_inspection_delete_log on public.inspections;
create trigger trg_inspection_delete_log
  after delete on public.inspections
  for each row execute function public.fn_inspection_delete_log();

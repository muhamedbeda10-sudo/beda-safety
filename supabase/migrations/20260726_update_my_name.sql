-- Any active user can update their own display name (and nothing else).
create or replace function public.fn_update_my_name(p_name text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null then
    raise exception 'FORBIDDEN: not signed in';
  end if;
  if length(v_name) < 2 then
    raise exception 'INVALID_INPUT: name too short';
  end if;
  update public.profiles set name = v_name where id = auth.uid() and is_active;
  if not found then
    raise exception 'FORBIDDEN: inactive account';
  end if;
end;
$$;

revoke execute on function public.fn_update_my_name(text) from anon, public;
grant execute on function public.fn_update_my_name(text) to authenticated;

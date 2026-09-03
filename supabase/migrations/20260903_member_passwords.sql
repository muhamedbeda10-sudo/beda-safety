-- Per-person passwords on a shared login.
--
-- A shared account (e.g. hse2@) has several people on it. Each person gets
-- their own password: signing in with it proves who they are, so the app no
-- longer has to ask. The account's own password still works and falls back
-- to the "who is inspecting?" picker.

-- hashes live in their own table with NO policies, so RLS denies every
-- client read outright — only SECURITY DEFINER functions and the
-- service role can reach them.
create table if not exists public.profile_member_secrets (
  member_id uuid primary key references public.profile_members(id) on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.profile_member_secrets enable row level security;
revoke all on public.profile_member_secrets from anon, authenticated;

-- readable flag so the admin screen can show who already has a password
alter table public.profile_members add column if not exists has_password boolean not null default false;

-- Admin sets or clears a person's password. Passing null/empty clears it.
create or replace function public.fn_set_member_password(p_member_id uuid, p_password text)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_pw text := nullif(trim(coalesce(p_password, '')), '');
begin
  if public.fn_current_role() <> 'admin' then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  if not exists (select 1 from public.profile_members where id = p_member_id) then
    raise exception 'NOT_FOUND: person missing';
  end if;

  if v_pw is null then
    delete from public.profile_member_secrets where member_id = p_member_id;
    update public.profile_members set has_password = false where id = p_member_id;
    return;
  end if;

  if length(v_pw) < 6 then
    raise exception 'WEAK_PASSWORD: at least 6 characters';
  end if;

  insert into public.profile_member_secrets (member_id, password_hash)
  values (p_member_id, extensions.crypt(v_pw, extensions.gen_salt('bf', 10)))
  on conflict (member_id) do update
    set password_hash = excluded.password_hash, updated_at = now();

  update public.profile_members set has_password = true where id = p_member_id;
end;
$$;

revoke all on function public.fn_set_member_password(uuid, text) from public, anon;
grant execute on function public.fn_set_member_password(uuid, text) to authenticated;

-- Resolves "which person on this account owns this password?".
-- This is a credential oracle, so no client may call it: the `member-login`
-- Edge Function calls it with the service-role key and nothing else can.
create or replace function public.fn_resolve_member_login(p_email text, p_password text)
returns table (profile_id uuid, member_name text)
language sql
security definer
set search_path to 'public', 'extensions', 'auth'
as $$
  select m.profile_id, m.name
  from public.profile_members m
  join public.profile_member_secrets s on s.member_id = m.id
  join public.profiles p on p.id = m.profile_id
  join auth.users u on u.id = p.id
  where m.is_active
    and p.is_active
    and lower(u.email) = lower(trim(p_email))
    and s.password_hash = extensions.crypt(p_password, s.password_hash)
  limit 1;
$$;

revoke all on function public.fn_resolve_member_login(text, text) from public, anon, authenticated;
grant execute on function public.fn_resolve_member_login(text, text) to service_role;

-- On a shared account nobody may record an inspection anonymously: the name
-- must be one of the people listed on that account, which only a personal
-- password can produce. (Applied as migration `require_personal_inspector`;
-- it re-creates fn_submit_equipment_inspection with this guard at the top:
--
--   v_who := nullif(trim(coalesce(p_inspector_name, '')), '');
--   select exists (
--     select 1 from public.profile_members
--     where profile_id = auth.uid() and is_active
--   ) into v_shared;
--
--   if v_shared then
--     if v_who is null or not exists (
--       select 1 from public.profile_members
--       where profile_id = auth.uid() and is_active and name = v_who
--     ) then
--       raise exception 'INSPECTOR_REQUIRED: sign in with your own password';
--     end if;
--   elsif v_who is null then
--     select name into v_who from public.profiles where id = auth.uid();
--   end if;

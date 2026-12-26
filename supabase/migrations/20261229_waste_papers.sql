-- The papers of the waste companies (contracts, licences, tax papers), agreed by
-- the owner on 2026-12-24: for managers and whoever the owner names.
--
-- 1. Papers: whose it is, what it is, and the day it ends. Stopped, never deleted.
-- 2. Versions: each file put up stays; a newer one does not remove the older.
-- 3. The files, in a closed bucket. The original stays with the department.
--
-- Everything here is new. No existing row, table or permission is changed, and
-- nobody is given anything: waste.docs exists since 20261226 and is held by nobody
-- but the managers.
--
-- To go back (only while nothing was recorded, or after it was exported):
--   drop table public.waste_paper_versions, public.waste_papers;
--   drop function public.fn_save_waste_paper(uuid, timestamptz, jsonb);
--   drop policy waste_papers_read on storage.objects;
--   drop policy waste_papers_upload on storage.objects;
--   The bucket waste-papers may stay: nobody can reach it then.
--   Putting the older screens back is enough by itself: they do not read these tables.

set local lock_timeout = '5s';

create table if not exists public.waste_papers (
  id uuid primary key,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid not null references public.profiles (id),
  updated_by uuid not null references public.profiles (id),
  -- the opened form that saved it last
  form_id uuid,

  company_id uuid not null references public.waste_companies (id),
  -- a contract between two of them is one paper
  other_company_id uuid references public.waste_companies (id),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- of the newest version; null for a paper that does not end
  expires_on date,
  note text not null default '' check (char_length(note) <= 1000),
  is_active boolean not null default true,
  constraint waste_papers_two_companies check (other_company_id <> company_id)
);

create table if not exists public.waste_paper_versions (
  id uuid primary key,
  paper_id uuid not null references public.waste_papers (id),
  version_no int not null,
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 300),
  expires_on date,
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid not null references public.profiles (id),
  unique (paper_id, version_no)
);

create index if not exists waste_papers_company_idx on public.waste_papers (company_id);

alter table public.waste_papers enable row level security;
alter table public.waste_paper_versions enable row level security;

-- they hold prices and tax details: not for everyone who sees the waste
create policy waste_papers_select on public.waste_papers
  for select to authenticated using (public.fn_can('waste.docs'));
create policy waste_paper_versions_select on public.waste_paper_versions
  for select to authenticated using (public.fn_can('waste.docs'));

-- p_id is made by the screen, so a save sent twice is one paper. p_seen is the
-- updated_at the person was looking at, or null for a new one. With a `version`
-- the file becomes the newest; without one, only what is written is corrected.
create or replace function public.fn_save_waste_paper(
  p_id uuid, p_seen timestamptz, p_paper jsonb
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v public.waste_papers%rowtype;
  v_exists boolean;
  v_company uuid := nullif(p_paper->>'company_id', '')::uuid;
  v_other uuid := nullif(p_paper->>'other_company_id', '')::uuid;
  v_form_id uuid := nullif(p_paper->>'form_id', '')::uuid;
  v_ends date := nullif(p_paper->>'expires_on', '')::date;
  v_title text := btrim(coalesce(p_paper->>'title', ''));
  v_file jsonb := nullif(p_paper->'version', 'null');
begin
  if not public.fn_can('waste.docs') then
    raise exception 'FORBIDDEN: not allowed';
  end if;
  if p_id is null or v_company is null or v_title = '' then
    raise exception 'INVALID_INPUT: company or name missing';
  end if;

  if v_ends not between date '2000-01-01' and date '2099-12-31' then
    raise exception 'INVALID_INPUT: the year of the end date';
  end if;

  -- the same paper saved twice at once waits here for the first
  perform pg_advisory_xact_lock(hashtextextended('waste-paper:' || p_id::text, 0));
  select * into v from public.waste_papers where id = p_id for update;
  v_exists := found;
  if v_exists then
    -- a save whose answer never arrived may be sent again from the same opened form
    if v.updated_at is distinct from p_seen
       and (v.updated_by = auth.uid() and v.form_id = v_form_id) is not true then
      raise exception 'PAPER_CHANGED: changed since it was opened';
    end if;
  elsif p_seen is not null then
    raise exception 'NOT_FOUND: paper missing';
  end if;

  -- a stopped company keeps the papers it has and takes no new one
  if exists (
    select 1 from unnest(array[v_company, v_other]) x (id)
    where x.id is not null
      and not (v_exists and x.id in (v.company_id, coalesce(v.other_company_id, v.company_id)))
      and not exists (select 1 from public.waste_companies c where c.id = x.id and c.is_active)
  ) then
    raise exception 'WASTE_COMPANY: not a working company';
  end if;

  if v_exists then
    update public.waste_papers set
      company_id = v_company,
      other_company_id = v_other,
      title = v_title,
      expires_on = v_ends,
      note = btrim(coalesce(p_paper->>'note', '')),
      is_active = coalesce((p_paper->>'is_active')::boolean, true),
      form_id = v_form_id,
      updated_by = auth.uid(),
      updated_at = clock_timestamp()
    where id = p_id;
  else
    insert into public.waste_papers (
      id, created_by, updated_by, form_id, company_id, other_company_id, title, expires_on, note)
    values (p_id, auth.uid(), auth.uid(), v_form_id, v_company, v_other, v_title, v_ends,
            btrim(coalesce(p_paper->>'note', '')));
  end if;

  if v_file is not null
     and not exists (select 1 from public.waste_paper_versions
                     where id = (v_file->>'id')::uuid and paper_id = p_id) then
    if not exists (select 1 from storage.objects o
                   where o.bucket_id = 'waste-papers' and o.name = v_file->>'file_path') then
      raise exception 'INVALID_INPUT: a file that was not uploaded';
    end if;
    insert into public.waste_paper_versions (
      id, paper_id, version_no, file_path, file_name, expires_on, uploaded_by)
    select (v_file->>'id')::uuid, p_id, coalesce(max(version_no), 0) + 1,
           v_file->>'file_path', v_file->>'file_name', v_ends, auth.uid()
    from public.waste_paper_versions where paper_id = p_id;
  else
    -- the day was corrected: it is the day of the newest file
    update public.waste_paper_versions set expires_on = v_ends
    where paper_id = p_id and expires_on is distinct from v_ends
      and version_no = (select max(version_no) from public.waste_paper_versions where paper_id = p_id);
  end if;

  insert into public.audit_log (user_id, action, entity, entity_id, details)
  select auth.uid(), case when v_exists then 'update' else 'insert' end, 'waste_papers', p_id,
         jsonb_build_object('old', case when v_exists then to_jsonb(v) end, 'new', to_jsonb(w), 'version', v_file)
  from public.waste_papers w where w.id = p_id;
  return p_id;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('waste-papers', 'waste-papers', false, 20971520, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy waste_papers_read on storage.objects
  for select to authenticated
  using (bucket_id = 'waste-papers' and public.fn_can('waste.docs'));
create policy waste_papers_upload on storage.objects
  for insert to authenticated
  with check (bucket_id = 'waste-papers' and public.fn_can('waste.docs'));
-- no policy for deleting or replacing: a file that was put up stays

revoke insert, update, delete on public.waste_papers, public.waste_paper_versions from anon, authenticated;
revoke all on public.waste_papers, public.waste_paper_versions from anon;
revoke all on function public.fn_save_waste_paper(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.fn_save_waste_paper(uuid, timestamptz, jsonb) to authenticated;

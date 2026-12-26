-- One press, one inspection. When the connection drops after a save, the phone
-- does not know whether the inspection was recorded, and a second press used to
-- record it again. Now each save carries an id of its own, and the same id is
-- answered with the inspection it already made.
--
-- Only adds: one table and one function. fn_submit_equipment_inspection stays as
-- it is and does the work, so the version that runs before this one keeps
-- working. No existing row changes, and no permission.
--
-- The way back: release the version before, then
--   drop function public.fn_submit_inspection_once(uuid, uuid, text, jsonb, text, text, text);
--   drop table public.inspection_requests;
-- The inspections stay.

create table if not exists public.inspection_requests (
  request_id uuid primary key,
  inspection_id uuid not null references public.inspections (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists idx_inspection_requests_inspection
  on public.inspection_requests (inspection_id);

-- nobody reads or writes it but the function below
alter table public.inspection_requests enable row level security;
revoke all on public.inspection_requests from public, anon, authenticated;

create or replace function public.fn_submit_inspection_once(
  p_request_id uuid,
  p_equipment_id uuid,
  p_result text default null,
  p_answers jsonb default null,
  p_note text default null,
  p_photo_url text default null,
  p_inspector_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if p_request_id is null then
    raise exception 'INVALID_REQUEST: no id with the save';
  end if;

  -- the second of two at the same moment waits for the first, then finds it
  perform pg_advisory_xact_lock(hashtextextended('inspection:' || p_request_id::text, 0));

  select r.inspection_id into v_id
  from public.inspection_requests r
  where r.request_id = p_request_id;
  if found then
    if not exists (
      select 1 from public.inspections i
      where i.id = v_id and i.inspector_id = auth.uid() and i.equipment_id = p_equipment_id
    ) then
      raise exception 'INVALID_REQUEST: this id belongs to another inspection';
    end if;
    return v_id;
  end if;

  -- it asks for the permission and judges the answers, as before
  v_id := public.fn_submit_equipment_inspection(
    p_equipment_id, p_result, p_answers, p_note, p_photo_url, p_inspector_name
  );
  insert into public.inspection_requests (request_id, inspection_id) values (p_request_id, v_id);
  return v_id;
end;
$$;

revoke all on function public.fn_submit_inspection_once(uuid, uuid, text, jsonb, text, text, text) from public, anon;
grant execute on function public.fn_submit_inspection_once(uuid, uuid, text, jsonb, text, text, text) to authenticated;

insert into public.app_updates (released_on, title, body, is_published, created_by)
select date '2026-12-26',
       'الفحص أسرع، ومن غير تكرار',
       E'• بعد الفحص السليم الكاميرا بتفتح على طول للمعدة اللي بعدها، وبيظهر لك فاضل كام في نفس المكان.\n• زرار الحفظ قدامك دايمًا، ومكتوب جنبه جاوبت على كام بند.\n• لو النت قطع وقت الحفظ، دوس تاني من غير قلق: الفحص بيتسجل مرة واحدة.',
       true,
       (select id from public.profiles where role in ('owner', 'admin') order by created_at limit 1)
where not exists (select 1 from public.app_updates where title = 'الفحص أسرع، ومن غير تكرار');

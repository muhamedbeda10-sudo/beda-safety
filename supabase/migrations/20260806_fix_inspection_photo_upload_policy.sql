-- Photo upload was still limited to the pre-supervisor role list, so
-- supervisors hit "new row violates row-level security policy" when adding an
-- inspection photo. Everyone who can submit an inspection can attach a photo.
drop policy if exists inspection_photos_upload on storage.objects;
create policy inspection_photos_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'inspection-photos'
    and public.fn_current_role() = any (array['inspector', 'supervisor', 'admin'])
  );

-- Explicit read policy (the bucket is public, but keep the intent recorded).
drop policy if exists inspection_photos_read on storage.objects;
create policy inspection_photos_read on storage.objects
  for select to authenticated
  using (bucket_id = 'inspection-photos');

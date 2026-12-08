-- Deleting on the site now deletes for real: the database row and the picture files.
-- Removing files through the Storage API needs SELECT as well as DELETE on storage.objects
-- (the files are public anyway; this only lets admins see and remove them through the API).
create policy "admin select" on storage.objects for select to authenticated
  using (bucket_id = 'images' and is_admin());

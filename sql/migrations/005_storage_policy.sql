-- Lets a signed-in, non-anonymous user create signed URLs for the private bucket, and nothing else
-- (no listing, no direct authenticated download).
drop policy if exists "authenticated can sign property pictures" on storage.objects;
create policy "authenticated can sign property pictures"
on storage.objects for select to authenticated
using (
  bucket_id = 'property-pictures'
  and storage.allow_any_operation(array['storage.object.sign', 'storage.object.sign_many'])
  and ((select (auth.jwt() ->> 'is_anonymous')::boolean) is not true)
);

-- Rollback: drop policy if exists "authenticated can sign property pictures" on storage.objects;

-- NOT READY TO APPLY: this breaks the members' library until the site signs links.
--
-- Members' documents stop opening by their permanent address. Today the bucket
-- is public, so an address works for anyone who has it, and any visitor can list
-- the files.
--
-- Needed first, live in production:
--   1. /api/member/contents returns signed links for file_url, cover_image_url
--      and the gallery images. The app has always read the library from there, so
--      versions already installed keep working and no minimum version is needed.
--   2. The admin pages show signed links too, and saving a document never stores
--      a signed link (they expire) in member_contents or member_gallery_images.
--   3. A day of logs with no request to /object/public/member-private-files/.
--
-- Members get no rule of their own: the server already checks who is an active
-- member. The app also tries to sign with the member's session; that will be
-- refused and it then uses the link the site sent. A copy already in a browser
-- or cache may still open for a while after this.
--
-- Unchanged: the four "Admins can ... member private files" rules.

do $$
begin
  raise exception 'member-private-files: publish the site with signed links first, then delete this block';
end
$$;

set local lock_timeout = '5s';

update storage.buckets set public = false where id = 'member-private-files';

drop policy if exists "Public read member private files" on storage.objects;
drop policy if exists "Allow members to read private files" on storage.objects;

-- To go back to what was in place on 2026-12-28:
--
--   begin;
--   update storage.buckets set public = true where id = 'member-private-files';
--   create policy "Public read member private files" on storage.objects
--     for select to public using (bucket_id = 'member-private-files');
--   create policy "Allow members to read private files" on storage.objects
--     for select to authenticated using (bucket_id = 'member-private-files');
--   commit;

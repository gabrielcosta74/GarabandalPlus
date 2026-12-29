-- Only administrators may add, replace or delete prayer and novena images.
--
-- The rules said "Admins" but checked something else: novena-assets accepted
-- uploads from anyone, signed in or not, and prayer-assets let any signed-in
-- account upload, replace and delete.
--
-- is_admin() is the check already used by site-content: the account is in
-- public.admin_users and, when it has a second factor, the session went through
-- it. The admin pages upload from the browser with that same session.
--
-- Unchanged: public read of both buckets and the files already stored. Novenas
-- keep having no update or delete rule, as no page needs one.

set local lock_timeout = '5s';

drop policy if exists "Admins can upload novena assets" on storage.objects;
drop policy if exists "Admins can upload prayer assets" on storage.objects;
drop policy if exists "Admins can update prayer assets" on storage.objects;
drop policy if exists "Admins can delete prayer assets" on storage.objects;

create policy "Admins can upload novena assets"
on storage.objects for insert to authenticated
with check (bucket_id = 'novena-assets' and (select public.is_admin()));

create policy "Admins can upload prayer assets"
on storage.objects for insert to authenticated
with check (bucket_id = 'prayer-assets' and (select public.is_admin()));

create policy "Admins can update prayer assets"
on storage.objects for update to authenticated
using (bucket_id = 'prayer-assets' and (select public.is_admin()))
with check (bucket_id = 'prayer-assets' and (select public.is_admin()));

create policy "Admins can delete prayer assets"
on storage.objects for delete to authenticated
using (bucket_id = 'prayer-assets' and (select public.is_admin()));

-- Check afterwards: six rules, a public read for each bucket plus the four above.
--   select policyname, cmd, roles, qual, with_check from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and concat(qual, with_check) ~ '(novena|prayer)-assets' order by cmd;
--
-- To go back to the rules in place on 2026-12-28. This reopens uploads: if an
-- administrator is locked out, add them to public.admin_users instead.
--
--   begin;
--   drop policy if exists "Admins can upload novena assets" on storage.objects;
--   drop policy if exists "Admins can upload prayer assets" on storage.objects;
--   drop policy if exists "Admins can update prayer assets" on storage.objects;
--   drop policy if exists "Admins can delete prayer assets" on storage.objects;
--   create policy "Admins can upload novena assets" on storage.objects
--     for insert to public with check (bucket_id = 'novena-assets');
--   create policy "Admins can upload prayer assets" on storage.objects
--     for insert to public with check (bucket_id = 'prayer-assets'
--       and auth.role() = 'authenticated');
--   create policy "Admins can update prayer assets" on storage.objects
--     for update to public using (bucket_id = 'prayer-assets'
--       and auth.role() = 'authenticated');
--   create policy "Admins can delete prayer assets" on storage.objects
--     for delete to public using (bucket_id = 'prayer-assets'
--       and auth.role() = 'authenticated');
--   commit;

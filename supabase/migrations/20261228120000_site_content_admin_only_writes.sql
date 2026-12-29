-- Only administrators may add, replace or delete files in "site-content".
--
-- "Authenticated Upload/Update site-content" let any signed-in account write
-- here. Permissive rules add up, so they cancelled out the "Admins only" ones.
-- The January hardening meant to remove them but named them differently
-- ("Authenticated can upload site-content"), so its DROP IF EXISTS did nothing.
--
-- The admin rules now call is_admin(): the account is in public.admin_users and,
-- when it has a confirmed phone, the session went through the code. Before, any
-- address at the apostolate's domain was enough.
--
-- Unchanged: "Public Access site-content" (public read), files already stored,
-- and uploads made by the server with the service role, which skips these rules.

set local lock_timeout = '5s';

drop policy if exists "Authenticated Upload site-content" on storage.objects;
drop policy if exists "Authenticated Update site-content" on storage.objects;
drop policy if exists "Admins only upload site-content" on storage.objects;
drop policy if exists "Admins only update site-content" on storage.objects;
drop policy if exists "Admins only delete site-content" on storage.objects;

create policy "Admins only upload site-content"
on storage.objects for insert to authenticated
with check (bucket_id = 'site-content' and (select public.is_admin()));

create policy "Admins only update site-content"
on storage.objects for update to authenticated
using (bucket_id = 'site-content' and (select public.is_admin()))
with check (bucket_id = 'site-content' and (select public.is_admin()));

create policy "Admins only delete site-content"
on storage.objects for delete to authenticated
using (bucket_id = 'site-content' and (select public.is_admin()));

-- Check afterwards: exactly four rules, public read plus the three above.
--   select policyname, cmd, roles, qual, with_check from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and concat(qual, with_check) like '%site-content%' order by cmd;
--
-- To go back to the rules in place on 2026-12-28. This reopens uploads to every
-- account: if an administrator is locked out, add them to public.admin_users
-- instead.
--
--   begin;
--   drop policy if exists "Admins only upload site-content" on storage.objects;
--   drop policy if exists "Admins only update site-content" on storage.objects;
--   drop policy if exists "Admins only delete site-content" on storage.objects;
--   create policy "Admins only upload site-content" on storage.objects
--     for insert to authenticated with check (bucket_id = 'site-content'
--       and (auth.jwt() ->> 'email') like '%@apostoladodegarabandal.com'
--       and (select public.second_factor_ok()));
--   create policy "Admins only update site-content" on storage.objects
--     for update to authenticated using (bucket_id = 'site-content'
--       and (auth.jwt() ->> 'email') like '%@apostoladodegarabandal.com'
--       and (select public.second_factor_ok()));
--   create policy "Admins only delete site-content" on storage.objects
--     for delete to authenticated using (bucket_id = 'site-content'
--       and (auth.jwt() ->> 'email') like '%@apostoladodegarabandal.com'
--       and (select public.second_factor_ok()));
--   create policy "Authenticated Upload site-content" on storage.objects
--     for insert to authenticated with check (bucket_id = 'site-content');
--   create policy "Authenticated Update site-content" on storage.objects
--     for update to authenticated using (bucket_id = 'site-content');
--   commit;

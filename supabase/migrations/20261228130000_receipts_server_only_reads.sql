-- Payment receipts can no longer be listed or opened without going through the site.
--
-- "Public Access" let anyone, signed in or not, list and read the private bucket
-- "receipts". It checked the bucket and nothing else.
--
-- Nothing needs a replacement rule: the site and the app only reach receipts
-- through the server, which checks who is asking and hands out one-hour links
-- signed with the service role, and that role skips these rules.
--
-- Unchanged: files already stored, the bucket (already private) and "Users
-- upload/update/delete own receipts". Update and delete stop finding any file,
-- because they need read access too. No code uses them.

set local lock_timeout = '5s';

drop policy if exists "Public Access" on storage.objects;

-- Check afterwards: no SELECT or ALL rule for receipts.
--   select policyname, cmd, roles, qual, with_check from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and concat(qual, with_check) like '%''receipts''%' order by cmd;
--
-- To go back to the rule in place on 2026-12-28. This opens every receipt to
-- everyone again: if a receipt does not open, look at the server first.
--
--   create policy "Public Access" on storage.objects
--     for select to public using (bucket_id = 'receipts');

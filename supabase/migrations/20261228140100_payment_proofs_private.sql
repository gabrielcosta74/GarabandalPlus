-- NOT READY TO APPLY: the site has to send and open these proofs another way first.
--
-- Proofs of bank transfers stop opening by their permanent address. The bucket is
-- public, so an address works for anyone who has it. It cannot be listed.
--
-- Needed first, live in production:
--   1. DonationFlow and WinnerPaymentPanel send the proof to the server, which
--      stores it with the service role and keeps the path, not an address. They
--      now upload to the top of the bucket, which "Users upload own payment
--      proofs" refuses since 2026-01-20: only a folder named after the account
--      is accepted, and donors without an account have none.
--   2. The admin pages for donations, the auction and transactions open proofs
--      through signed links, including the one donation that has the old address.
--
-- Unchanged: files already stored and the four "Users ... own payment proofs"
-- rules, which only reach the account's own folder.

do $$
begin
  raise exception 'payment-proofs: publish the site with server uploads and signed links first, then delete this block';
end
$$;

set local lock_timeout = '5s';

update storage.buckets set public = false where id = 'payment-proofs';

-- To go back to what was in place on 2026-12-28:
--
--   update storage.buckets set public = true where id = 'payment-proofs';

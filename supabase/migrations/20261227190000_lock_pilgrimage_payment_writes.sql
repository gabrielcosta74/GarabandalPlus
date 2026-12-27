-- People could write their own rows here straight through the API: mark a
-- payment as verified, change its amount (and so queue a real invoice), or
-- change what their booking owes. Only the server writes these tables, with the
-- service role. Reading your own rows stays as it was.

drop policy if exists "Users can submit payments" on public.pilgrimage_payments;
drop policy if exists "Users create own payments only" on public.pilgrimage_payments;
drop policy if exists "Users update own payment metadata" on public.pilgrimage_payments;

drop policy if exists "Users can create own bookings" on public.bookings;
drop policy if exists "Users can update own bookings" on public.bookings;

-- The people in a booking: same rule, but keep reading your own.
drop policy if exists "Users can manage own pilgrims" on public.pilgrims;
drop policy if exists "Users can view own pilgrims" on public.pilgrims;
create policy "Users can view own pilgrims" on public.pilgrims for select
  using (exists (
    select 1 from public.bookings
    where bookings.id = pilgrims.booking_id and bookings.user_id = auth.uid()
  ));

revoke insert, update, delete, truncate, references, trigger
  on public.pilgrimage_payments, public.bookings, public.pilgrims
  from anon, authenticated;

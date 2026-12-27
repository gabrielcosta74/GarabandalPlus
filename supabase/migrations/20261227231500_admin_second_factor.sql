-- The admin area asks for a phone code, but these rules only looked at the email:
-- with the password alone, the data could still be read straight from the API.
--
-- Apply only after the site that asks for the code is live. Until then an admin
-- session has no way to confirm the code and would stop seeing this data.

-- True unless this account has a confirmed phone and the session skipped the code.
create or replace function public.second_factor_ok()
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = auth.uid() and f.status = 'verified'
    );
$$;

revoke all on function public.second_factor_ok() from public, anon;
grant execute on function public.second_factor_ok() to authenticated, service_role;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select exists (
    select 1
    from public.admin_users a
    where lower(a.email) = lower(nullif(auth.jwt() ->> 'email', ''))
  ) and public.second_factor_ok();
$$;

-- Older rules name the admin address instead of calling is_admin(). They keep
-- their condition and gain the same requirement. "payment proofs" also serves
-- members, who have no phone linked and so notice no difference.
do $$
declare
  rule record;
begin
  for rule in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage')
      and (coalesce(qual, '') || coalesce(with_check, '')) ~ '@apostoladodegarabandal\.com|rardo025@gmail\.com'
      and (coalesce(qual, '') || coalesce(with_check, '')) !~ 'second_factor_ok'
  loop
    execute format('alter policy %I on %I.%I to authenticated', rule.policyname, rule.schemaname, rule.tablename)
      || case when rule.qual is not null then format(' using ((%s) and (select public.second_factor_ok()))', rule.qual) else '' end
      || case when rule.with_check is not null then format(' with check ((%s) and (select public.second_factor_ok()))', rule.with_check) else '' end;
  end loop;
end;
$$;

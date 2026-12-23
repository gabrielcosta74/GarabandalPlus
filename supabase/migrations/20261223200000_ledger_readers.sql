-- People outside the admin team (the accountant) who may read the Contabilidade.
--
-- Only the server reads this table, with the service role. A row here never
-- makes anyone an admin: it only opens the read-only routes that call
-- requireLedgerReader().

create table if not exists public.ledger_readers (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1),
  name text,
  created_by text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by text,
  last_seen_at timestamptz
);

comment on table public.ledger_readers is
  'Read-only access to the Contabilidade (accountant). revoked_at not null = no access.';

alter table public.ledger_readers enable row level security;
revoke all on public.ledger_readers from anon, authenticated;
grant select, insert, update on public.ledger_readers to service_role;

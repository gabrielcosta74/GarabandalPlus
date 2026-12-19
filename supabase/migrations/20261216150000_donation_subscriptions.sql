-- Donativos mensais por cartão (Reduniq). Só o servidor lê e escreve.
-- Uma subscrição tem cobranças; cada cobrança confirmada cria um donativo normal.
create table public.donation_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'active', 'past_due', 'cancelled', 'failed')),
  amount_cents integer not null check (amount_cents between 100 and 500000),
  locale text not null default 'pt' check (locale in ('pt', 'en')),
  donor_name text not null,
  donor_email text not null,
  donor_address text not null,
  donor_city text not null,
  donor_zip text not null,
  donor_country text not null,
  donor_nif text,
  tax_id_requested boolean not null default false,
  -- Referência do cartão na Reduniq. O número do cartão nunca passa por aqui.
  payment_token_id text,
  billing_anchor_day smallint not null check (billing_anchor_day between 1 and 31),
  -- Só para o piloto: cobrar de N em N dias em vez de todos os meses.
  test_interval_days smallint check (test_interval_days between 1 and 28),
  next_charge_on date,
  consent_version text not null,
  consented_at timestamptz not null default now(),
  past_due_since timestamptz,
  cancel_requested_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by text check (cancelled_by in ('donor', 'admin', 'unpaid')),
  reconciled_at timestamptz,
  last_error text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.donation_subscription_charges (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.donation_subscriptions(id) on delete restrict,
  -- checkout: a pessoa paga na página da Reduniq; renewal: cobrança automática.
  kind text not null check (kind in ('checkout', 'renewal')),
  state text not null default 'creating' check (state in ('creating', 'pending', 'scheduled', 'review', 'paid', 'failed', 'cancelled')),
  amount_cents integer not null check (amount_cents between 100 and 500000),
  due_on date not null,
  checkout_token text unique,
  checkout_url text,
  gateway_id text unique,
  transaction_id text unique,
  payment_token text,
  donation_id uuid references public.donations(id) on delete set null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A regra que impede cobrar duas vezes: só uma cobrança em aberto por subscrição.
create unique index donation_subscription_charges_one_open on public.donation_subscription_charges (subscription_id)
  where state in ('creating', 'pending', 'scheduled', 'review');
create index donation_subscription_charges_history on public.donation_subscription_charges (subscription_id, created_at desc);
create index donation_subscription_charges_unrecorded on public.donation_subscription_charges (paid_at)
  where state = 'paid' and donation_id is null;
create index donation_subscription_charges_donation on public.donation_subscription_charges (donation_id);
create index donation_subscriptions_work on public.donation_subscriptions (reconciled_at nulls first)
  where status in ('pending', 'active', 'past_due');
create index donation_subscriptions_email on public.donation_subscriptions (lower(donor_email));
create index donation_subscriptions_user on public.donation_subscriptions (user_id);

create trigger donation_subscriptions_set_updated_at before update on public.donation_subscriptions
  for each row execute function public.set_current_timestamp_updated_at();
create trigger donation_subscription_charges_set_updated_at before update on public.donation_subscription_charges
  for each row execute function public.set_current_timestamp_updated_at();

alter table public.donation_subscriptions enable row level security;
alter table public.donation_subscription_charges enable row level security;
revoke all on public.donation_subscriptions, public.donation_subscription_charges from anon, authenticated;
grant all on public.donation_subscriptions, public.donation_subscription_charges to service_role;

-- Reserva a próxima cobrança. Devolve vazio se não houver nada para marcar.
create function public.donation_subscription_claim_charge(p_subscription_id uuid)
returns setof public.donation_subscription_charges
language plpgsql set search_path = '' as $$
declare
  s public.donation_subscriptions;
  v_today date := (now() at time zone 'Europe/Lisbon')::date;
begin
  select * into s from public.donation_subscriptions where id = p_subscription_id for update;
  if not found or s.status <> 'active' or s.cancel_requested_at is not null
     or s.payment_token_id is null or s.next_charge_on is null then
    return;
  end if;
  return query
    insert into public.donation_subscription_charges (subscription_id, kind, amount_cents, due_on)
    values (s.id, 'renewal', s.amount_cents, greatest(s.next_charge_on, v_today + 1))
    on conflict do nothing
    returning *;
end;
$$;

-- Regista um pagamento confirmado e avança a data seguinte. Pode repetir-se sem efeito.
-- Dinheiro recebido fica sempre registado, mesmo que a subscrição já esteja cancelada.
create function public.donation_subscription_record_charge(
  p_charge_id uuid, p_transaction_id text, p_payment_token text, p_card_id text
) returns text
language plpgsql set search_path = '' as $$
declare
  c public.donation_subscription_charges;
  s public.donation_subscriptions;
  v_month date;
  v_next date;
  v_card text;
begin
  if length(coalesce(p_transaction_id, '')) not between 1 and 100 then return 'mismatch'; end if;
  select * into s from public.donation_subscriptions
    where id = (select subscription_id from public.donation_subscription_charges where id = p_charge_id) for update;
  if not found then return 'mismatch'; end if;
  select * into c from public.donation_subscription_charges where id = p_charge_id for update;
  if c.state = 'paid' then
    return case when c.transaction_id = p_transaction_id then 'already' else 'mismatch' end;
  end if;

  if s.test_interval_days is not null then
    v_next := c.due_on + s.test_interval_days;
  else
    v_month := (date_trunc('month', c.due_on::timestamp) + interval '1 month')::date;
    v_next := v_month + least(s.billing_anchor_day - 1, ((v_month + interval '1 month')::date - v_month) - 1);
  end if;
  v_card := case when c.kind = 'checkout' then coalesce(p_card_id, s.payment_token_id) else s.payment_token_id end;

  update public.donation_subscription_charges
    set state = 'paid', transaction_id = p_transaction_id, payment_token = p_payment_token, paid_at = now(), checkout_url = null
    where id = c.id;
  update public.donation_subscriptions set
    payment_token_id = v_card,
    next_charge_on = greatest(s.next_charge_on, v_next),
    past_due_since = null,
    last_error = case when v_card is null then 'no_card' end,
    -- Sem cartão guardado não há mensalidade: fica como um donativo único.
    status = case when s.status = 'cancelled' then 'cancelled' when v_card is null then 'failed' else 'active' end
    where id = s.id;
  return 'recorded';
end;
$$;

revoke all on function public.donation_subscription_claim_charge(uuid) from public, anon, authenticated;
revoke all on function public.donation_subscription_record_charge(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.donation_subscription_claim_charge(uuid) to service_role;
grant execute on function public.donation_subscription_record_charge(uuid, text, text, text) to service_role;

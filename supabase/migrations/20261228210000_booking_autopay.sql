-- Prestações automáticas das peregrinações (Reduniq). Só o servidor lê e escreve.
-- Só acrescenta: não muda inscrições, pagamentos nem faturas que já existem.
-- Ver docs/PRESTACOES_AUTOMATICAS.md.
create table public.booking_autopay (
  id uuid primary key default gen_random_uuid(),
  -- Eliminar a inscrição não pode apagar o rasto: ainda há um cartão e uma cobrança por desligar.
  booking_id uuid references public.bookings(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'active', 'past_due', 'stopped', 'finished')),
  locale text not null default 'pt' check (locale in ('pt', 'en')),
  contact_name text not null,
  contact_email text not null,
  trip_title text not null,
  -- Referência do cartão na Reduniq. O número do cartão nunca passa por aqui.
  payment_token_id text,
  -- Só marca, últimos 4 algarismos e validade.
  card jsonb,
  -- Cartões que já não servem e ainda estão por apagar na Reduniq.
  retired_tokens text[] not null default '{}',
  consent_version text not null,
  consented_at timestamptz not null default now(),
  -- A prestação que foi recusada: enquanto for ela a que falta, não se volta a cobrar.
  failed_installment_on date,
  stop_requested_at timestamptz,
  stop_reason text check (stop_reason in ('pilgrim', 'admin', 'paid', 'booking_cancelled', 'plan_ended', 'no_card', 'checkout_failed')),
  stopped_at timestamptz,
  reconciled_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.booking_autopay_charges (
  id uuid primary key default gen_random_uuid(),
  autopay_id uuid not null references public.booking_autopay(id) on delete restrict,
  -- checkout: a pessoa paga na página da Reduniq e o cartão fica guardado (o dinheiro
  --   segue o caminho normal dos pagamentos); scheduled: prestação marcada; now: «Pagar já».
  kind text not null check (kind in ('checkout', 'scheduled', 'now')),
  state text not null default 'creating' check (state in ('creating', 'pending', 'scheduled', 'review', 'paid', 'failed', 'cancelled')),
  order_ref text not null unique,
  -- Valores em cêntimos, iguais aos de pilgrimage_payments: o que conta para a inscrição, e a taxa.
  base_cents integer not null check (base_cents > 0),
  fee_cents integer not null check (fee_cents >= 0),
  -- Data da prestação no plano e dia em que a Reduniq cobra.
  installment_on date,
  due_on date not null,
  -- Cartão com que foi marcada: trocar de cartão obriga a marcar de novo.
  card_token_id text,
  checkout_token text unique,
  gateway_id text unique,
  transaction_id text unique,
  payment_token text,
  payment_id uuid references public.pilgrimage_payments(id) on delete set null,
  paid_at timestamptz,
  -- Quando o pagamento ficou lançado na inscrição (ou entregue ao admin, se ela já não existir).
  recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index booking_autopay_one_live on public.booking_autopay (booking_id)
  where status in ('pending', 'active', 'past_due');
-- A regra que impede cobrar duas vezes: só uma cobrança automática em aberto.
create unique index booking_autopay_charges_one_open on public.booking_autopay_charges (autopay_id)
  where kind <> 'checkout' and state in ('creating', 'pending', 'scheduled', 'review');
create index booking_autopay_booking on public.booking_autopay (booking_id, created_at desc);
create index booking_autopay_user on public.booking_autopay (user_id);
create index booking_autopay_work on public.booking_autopay (reconciled_at nulls first)
  where status in ('pending', 'active', 'past_due');
create index booking_autopay_charges_history on public.booking_autopay_charges (autopay_id, created_at desc);
create index booking_autopay_charges_payment on public.booking_autopay_charges (payment_id);
create index booking_autopay_charges_unrecorded on public.booking_autopay_charges (paid_at)
  where state = 'paid' and recorded_at is null;

create trigger booking_autopay_set_updated_at before update on public.booking_autopay
  for each row execute function public.set_current_timestamp_updated_at();
create trigger booking_autopay_charges_set_updated_at before update on public.booking_autopay_charges
  for each row execute function public.set_current_timestamp_updated_at();

alter table public.booking_autopay enable row level security;
alter table public.booking_autopay_charges enable row level security;
revoke all on public.booking_autopay, public.booking_autopay_charges from anon, authenticated;
grant all on public.booking_autopay, public.booking_autopay_charges to service_role;

-- Reserva a próxima cobrança. Devolve vazio se não se puder cobrar.
-- Última barreira: nunca reserva mais do que falta pagar na inscrição.
create function public.booking_autopay_claim_charge(
  p_autopay_id uuid, p_kind text, p_base_cents integer, p_fee_cents integer, p_installment_on date, p_due_on date
) returns setof public.booking_autopay_charges
language plpgsql set search_path = '' as $$
declare
  a public.booking_autopay;
  b public.bookings;
  v_paid numeric;
  v_id uuid := gen_random_uuid();
begin
  if p_kind not in ('scheduled', 'now') then raise exception 'invalid_kind'; end if;
  select * into a from public.booking_autopay where id = p_autopay_id for update;
  if not found or a.status <> 'active' or a.stop_requested_at is not null or a.payment_token_id is null or a.booking_id is null then
    return;
  end if;
  select * into b from public.bookings where id = a.booking_id for update;
  if not found or lower(coalesce(b.status, '')) in ('cancelled', 'canceled') then return; end if;
  select coalesce(sum(amount), 0) into v_paid from public.pilgrimage_payments
    where booking_id = b.id and status in ('verified', 'succeeded', 'paid', 'manual') and coalesce(deleted, false) = false;
  v_paid := greatest(v_paid, coalesce(b.paid_amount, 0));
  if p_base_cents > round((coalesce(b.total_amount, 0) - v_paid) * 100) then return; end if;

  return query
    insert into public.booking_autopay_charges (id, autopay_id, kind, order_ref, base_cents, fee_cents, installment_on, due_on, card_token_id)
    values (v_id, a.id, p_kind, 'pa-' || v_id, p_base_cents, p_fee_cents, p_installment_on, p_due_on, a.payment_token_id)
    on conflict do nothing
    returning *;
end;
$$;

-- Marca uma cobrança automática como paga. Pode repetir-se sem efeito, e aceita
-- cobranças já canceladas ou desligadas: dinheiro recebido fica sempre registado.
create function public.booking_autopay_record_charge(
  p_charge_id uuid, p_transaction_id text, p_payment_token text
) returns text
language plpgsql set search_path = '' as $$
declare
  c public.booking_autopay_charges;
begin
  if length(coalesce(p_transaction_id, '')) not between 1 and 100 then return 'mismatch'; end if;
  select * into c from public.booking_autopay_charges where id = p_charge_id for update;
  if not found or c.kind = 'checkout' then return 'mismatch'; end if;
  if c.state = 'paid' then
    return case when c.transaction_id = p_transaction_id then 'already' else 'mismatch' end;
  end if;
  update public.booking_autopay_charges
    set state = 'paid', transaction_id = p_transaction_id, payment_token = p_payment_token, paid_at = now()
    where id = c.id;
  return 'recorded';
end;
$$;

revoke all on function public.booking_autopay_claim_charge(uuid, text, integer, integer, date, date) from public, anon, authenticated;
revoke all on function public.booking_autopay_record_charge(uuid, text, text) from public, anon, authenticated;
grant execute on function public.booking_autopay_claim_charge(uuid, text, integer, integer, date, date) to service_role;
grant execute on function public.booking_autopay_record_charge(uuid, text, text) to service_role;

-- Renovação automática da quota anual no cartão (Reduniq). Só o servidor lê e escreve.
-- Só acrescenta: não muda membros, pagamentos nem faturas que já existem.
-- Ver docs/QUOTA_AUTOMATICA.md.
create table public.quota_autopay (
  id uuid primary key default gen_random_uuid(),
  -- Eliminar a conta não pode apagar o rasto: ainda há um cartão e talvez uma cobrança por desligar.
  user_id uuid references public.membros(id) on delete set null,
  -- pending: à espera do primeiro pagamento; active: renova sozinha; stopped: desligada.
  status text not null default 'pending' check (status in ('pending', 'active', 'stopped')),
  locale text not null default 'pt' check (locale in ('pt', 'en', 'es')),
  -- Referência do cartão na Reduniq. O número do cartão nunca passa por aqui.
  payment_token_id text,
  -- Só marca, últimos 4 algarismos e validade.
  card jsonb,
  -- Cartões que já não servem e ainda estão por apagar na Reduniq.
  retired_tokens text[] not null default '{}',
  consent_version text not null,
  consented_at timestamptz not null default now(),
  stop_requested_at timestamptz,
  stop_reason text check (stop_reason in ('member', 'admin', 'card_declined', 'card_expired', 'membership_ended', 'lapsed', 'no_card', 'checkout_failed')),
  stopped_at timestamptz,
  reconciled_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.quota_autopay_charges (
  id uuid primary key default gen_random_uuid(),
  autopay_id uuid not null references public.quota_autopay(id) on delete restrict,
  -- checkout: a pessoa paga na página da Reduniq e o cartão fica guardado (o dinheiro
  --   segue o caminho normal da quota); renewal: a cobrança automática de um ano.
  kind text not null check (kind in ('checkout', 'renewal')),
  state text not null default 'creating' check (state in ('creating', 'pending', 'scheduled', 'review', 'paid', 'failed', 'cancelled')),
  order_ref text not null unique,
  -- Total cobrado, já com a taxa: o mesmo que fica em pagamentos_quotas.valor.
  amount_cents integer not null check (amount_cents > 0),
  -- O fim da quota que esta cobrança renova: uma só cobrança por cada um.
  renews_from date,
  due_on date not null,
  card_token_id text,
  checkout_token text unique,
  gateway_id text unique,
  transaction_id text unique,
  payment_token text,
  payment_id uuid references public.pagamentos_quotas(id) on delete set null,
  paid_at timestamptz,
  -- Quando o pagamento ficou lançado na quota (ou entregue ao admin, se a conta já não existir).
  recorded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'checkout' or renews_from is not null)
);

create unique index quota_autopay_one_live on public.quota_autopay (user_id) where status in ('pending', 'active');
-- As duas regras que impedem cobrar duas vezes: uma cobrança em aberto, e uma paga por cada ano.
create unique index quota_autopay_charges_one_open on public.quota_autopay_charges (autopay_id)
  where kind = 'renewal' and state in ('creating', 'scheduled', 'review');
create unique index quota_autopay_charges_one_per_year on public.quota_autopay_charges (autopay_id, renews_from)
  where kind = 'renewal' and state in ('creating', 'scheduled', 'review', 'paid');
create index quota_autopay_user on public.quota_autopay (user_id, created_at desc);
create index quota_autopay_work on public.quota_autopay (reconciled_at nulls first) where status in ('pending', 'active');
create index quota_autopay_charges_history on public.quota_autopay_charges (autopay_id, created_at desc);
create index quota_autopay_charges_payment on public.quota_autopay_charges (payment_id);

create trigger quota_autopay_set_updated_at before update on public.quota_autopay
  for each row execute function public.set_current_timestamp_updated_at();
create trigger quota_autopay_charges_set_updated_at before update on public.quota_autopay_charges
  for each row execute function public.set_current_timestamp_updated_at();

alter table public.quota_autopay enable row level security;
alter table public.quota_autopay_charges enable row level security;
revoke all on public.quota_autopay, public.quota_autopay_charges from anon, authenticated;
grant all on public.quota_autopay, public.quota_autopay_charges to service_role;

-- Reserva a cobrança de um ano. Devolve vazio se não se puder cobrar.
-- Última barreira: só reserva se a quota ainda acabar no dia que se quer renovar.
-- Quem entretanto pagou de outra forma já tem outra data.
create function public.quota_autopay_claim_charge(
  p_autopay_id uuid, p_renews_from date, p_amount_cents integer, p_due_on date
) returns setof public.quota_autopay_charges
language plpgsql set search_path = '' as $$
declare
  a public.quota_autopay;
  m public.membros;
  v_id uuid := gen_random_uuid();
begin
  select * into a from public.quota_autopay where id = p_autopay_id for update;
  if not found or a.status <> 'active' or a.stop_requested_at is not null or a.payment_token_id is null then return; end if;
  select * into m from public.membros where id = a.user_id for update;
  if not found or m.proxima_quota is distinct from p_renews_from or not coalesce(m.is_membro, false)
     or lower(coalesce(m.tipo_subscricao, '')) like '%fundador%' then
    return;
  end if;

  return query
    insert into public.quota_autopay_charges (id, autopay_id, kind, order_ref, amount_cents, renews_from, due_on, card_token_id)
    values (v_id, a.id, 'renewal', 'qa-' || v_id, p_amount_cents, p_renews_from, p_due_on, a.payment_token_id)
    on conflict do nothing
    returning *;
end;
$$;

-- Marca uma cobrança automática como paga. Pode repetir-se sem efeito, e aceita
-- cobranças já canceladas ou desligadas: dinheiro recebido fica sempre registado.
create function public.quota_autopay_record_charge(
  p_charge_id uuid, p_transaction_id text, p_payment_token text
) returns text
language plpgsql set search_path = '' as $$
declare
  c public.quota_autopay_charges;
begin
  if length(coalesce(p_transaction_id, '')) not between 1 and 100 then return 'mismatch'; end if;
  select * into c from public.quota_autopay_charges where id = p_charge_id for update;
  if not found or c.kind <> 'renewal' then return 'mismatch'; end if;
  if c.state = 'paid' then
    return case when c.transaction_id = p_transaction_id then 'already' else 'mismatch' end;
  end if;
  update public.quota_autopay_charges
    set state = 'paid', transaction_id = p_transaction_id, payment_token = p_payment_token, paid_at = now()
    where id = c.id;
  return 'recorded';
end;
$$;

revoke all on function public.quota_autopay_claim_charge(uuid, date, integer, date) from public, anon, authenticated;
revoke all on function public.quota_autopay_record_charge(uuid, text, text) from public, anon, authenticated;
grant execute on function public.quota_autopay_claim_charge(uuid, date, integer, date) to service_role;
grant execute on function public.quota_autopay_record_charge(uuid, text, text) to service_role;

-- Contas da viagem ligadas ao banco, mesmo sem proforma.
--
-- Um pagamento do banco só se ligava a um hotel depois de escrever a proforma.
-- Agora pode ligar-se logo: o acordo fica marcado como «sem proforma»
-- (total_estimated), o pago vem do banco e o custo da viagem continua a ser o
-- calculado na Logística até a proforma chegar.
-- Só acrescenta: não muda acordos, pagamentos nem faturas que já existem.

alter table public.supplier_agreements
  add column if not exists total_estimated boolean not null default false;

comment on column public.supplier_agreements.total_estimated is
  'Sem proforma: total_amount é só a nossa estimativa e não limita os pagamentos.';

-- Igual à versão de 20261108090000, mas sem proforma o total não trava nada.
create or replace function public.ledger_link_agreement_payment(
  p_transaction_id uuid,
  p_agreement_id uuid,
  p_actor text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_movement public.bank_transactions%rowtype;
  v_agreement public.supplier_agreements%rowtype;
  v_paid numeric;
  v_title text;
begin
  select * into v_movement from public.bank_transactions where id = p_transaction_id for update;
  if not found or v_movement.amount >= 0 or v_movement.status = 'ignored' then
    raise exception 'Só uma despesa pode pagar um acordo.' using errcode = 'P0001';
  end if;
  perform public.ledger_assert_period_open(v_movement.period);
  select * into v_agreement from public.supplier_agreements where id = p_agreement_id for update;
  if not found or v_agreement.status <> 'open' then
    raise exception 'Acordo indisponível.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bank_transaction_links where bank_transaction_id = p_transaction_id and target_type = 'agreement') then
    raise exception 'Este pagamento já está ligado a um acordo.' using errcode = 'P0001';
  end if;
  v_paid := public.ledger_agreement_paid(p_agreement_id) + abs(v_movement.amount);
  if v_agreement.total_estimated then
    update public.supplier_agreements set total_amount = greatest(total_amount, v_paid) where id = p_agreement_id;
  elsif v_paid > v_agreement.total_amount + 0.01 then
    raise exception 'Este pagamento ultrapassa o total do acordo (% €). Reveja o valor da proforma.', v_agreement.total_amount using errcode = 'P0001';
  end if;

  select title into v_title from public.pilgrimages where id = v_agreement.pilgrimage_id;
  insert into public.bank_transaction_links (bank_transaction_id, target_type, target_id, amount, label, method, created_by)
  values (p_transaction_id, 'agreement', p_agreement_id::text, abs(v_movement.amount),
          v_agreement.supplier || ' · ' || coalesce(v_title, 'Peregrinação'), 'manual', p_actor);
  perform public.ledger_sync_agreement(p_agreement_id);
end;
$$;

-- Igual à anterior. Sem proforma e sem mais pagamentos do banco, o acordo já
-- não diz nada: fecha-se, e a linha volta a ter só o que foi escrito à mão.
create or replace function public.ledger_unlink_agreement_payment(
  p_transaction_id uuid,
  p_actor text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_agreement_id text;
begin
  delete from public.bank_transaction_links
  where bank_transaction_id = p_transaction_id and target_type = 'agreement'
  returning target_id into v_agreement_id;
  if v_agreement_id is null then
    raise exception 'Este pagamento não está ligado a nenhum acordo.' using errcode = 'P0001';
  end if;
  perform public.ledger_sync_agreement(v_agreement_id::uuid);
  update public.supplier_agreements a
  set status = 'cancelled', hotel_stay_id = null, cost_id = null
  where a.id = v_agreement_id::uuid and a.total_estimated and a.status = 'open'
    and not exists (select 1 from public.bank_transaction_links l where l.target_type = 'agreement' and l.target_id = v_agreement_id)
    and not exists (select 1 from public.expense_documents d where d.agreement_id = a.id);
end;
$$;

-- Corrige o que foi pago fora do banco sem transformar a estimativa em proforma.
create or replace function public.logistics_set_paid_outside(p_agreement_id uuid, p_amount numeric)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_agreement public.supplier_agreements%rowtype;
  v_paid numeric;
begin
  select * into v_agreement from public.supplier_agreements where id = p_agreement_id for update;
  if not found or v_agreement.status <> 'open' then
    raise exception 'Acordo indisponível.' using errcode = 'P0001';
  end if;
  if p_amount is null or p_amount < 0 then
    raise exception 'O valor já pago fora do banco não é válido.' using errcode = 'P0001';
  end if;
  v_paid := public.ledger_agreement_paid(p_agreement_id) - v_agreement.paid_outside_bank + round(p_amount, 2);
  if not v_agreement.total_estimated and v_paid > v_agreement.total_amount + 0.01 then
    raise exception 'Fica acima do total da proforma (% €).', v_agreement.total_amount using errcode = 'P0001';
  end if;
  update public.supplier_agreements
  set paid_outside_bank = round(p_amount, 2),
      total_amount = case when total_estimated then greatest(total_amount, v_paid) else total_amount end
  where id = p_agreement_id;
  perform public.ledger_sync_agreement(p_agreement_id);
end;
$$;

-- Liga um pagamento do banco a um custo da viagem, tudo ou nada: cria o custo
-- quando é novo e o acordo quando ainda não há.
create or replace function public.logistics_link_payment(
  p_pilgrimage_id uuid,
  p_transaction_id uuid,
  p_hotel_stay_id uuid,
  p_cost_id uuid,
  p_new_name text,
  p_new_kind text,
  p_new_supplier text,
  p_estimate numeric,
  p_proforma numeric,
  p_outside numeric,
  p_actor text
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_amount numeric;
  v_cost_id uuid := p_cost_id;
  v_supplier text;
  v_owner uuid;
  v_agreement_id uuid;
  v_outside numeric := round(coalesce(p_outside, 0), 2);
begin
  if num_nonnulls(p_hotel_stay_id, p_cost_id, nullif(btrim(coalesce(p_new_name, '')), '')) <> 1 then
    raise exception 'Escolha um custo da viagem.' using errcode = 'P0001';
  end if;
  if v_outside < 0 then
    raise exception 'O valor já pago fora do banco não é válido.' using errcode = 'P0001';
  end if;
  select abs(amount) into v_amount from public.bank_transactions where id = p_transaction_id and amount < 0 for update;
  if v_amount is null then
    raise exception 'Esse pagamento já não está no banco.' using errcode = 'P0001';
  end if;

  if p_hotel_stay_id is not null then
    select pilgrimage_id, coalesce(nullif(btrim(hotel), ''), nullif(btrim(city), ''), 'Hotel')
      into v_owner, v_supplier
      from public.pilgrimage_hotel_stays where id = p_hotel_stay_id for update;
  elsif p_cost_id is not null then
    select pilgrimage_id, coalesce(nullif(btrim(supplier), ''), nullif(btrim(location), ''), 'Fornecedor')
      into v_owner, v_supplier
      from public.pilgrimage_costs where id = p_cost_id for update;
  else
    v_supplier := coalesce(nullif(btrim(coalesce(p_new_supplier, '')), ''), btrim(p_new_name));
    insert into public.pilgrimage_costs (pilgrimage_id, kind, supplier, location, unit_price, pax, status, price_source, display_order)
    values (
      p_pilgrimage_id, p_new_kind, left(btrim(coalesce(p_new_supplier, '')), 120), left(btrim(p_new_name), 200),
      v_amount, 1, 'confirmed', 'supplier',
      coalesce((select max(display_order) + 1 from public.pilgrimage_costs where pilgrimage_id = p_pilgrimage_id), 1)
    )
    returning id, pilgrimage_id into v_cost_id, v_owner;
  end if;
  if v_owner is distinct from p_pilgrimage_id then
    raise exception 'Esse custo não é desta peregrinação.' using errcode = 'P0001';
  end if;

  select id into v_agreement_id from public.supplier_agreements
  where status = 'open'
    and ((p_hotel_stay_id is not null and hotel_stay_id = p_hotel_stay_id) or (v_cost_id is not null and cost_id = v_cost_id))
  for update;
  if v_agreement_id is null then
    insert into public.supplier_agreements (
      pilgrimage_id, hotel_stay_id, cost_id, supplier, total_amount, paid_outside_bank, total_estimated, created_by
    )
    values (
      p_pilgrimage_id, p_hotel_stay_id, v_cost_id, left(v_supplier, 120),
      coalesce(round(p_proforma, 2), greatest(round(coalesce(p_estimate, 0), 2), v_amount + v_outside)),
      v_outside, p_proforma is null, p_actor
    )
    returning id into v_agreement_id;
  end if;

  perform public.ledger_link_agreement_payment(p_transaction_id, v_agreement_id, p_actor);
  return v_agreement_id;
end;
$$;

revoke all on function public.logistics_set_paid_outside(uuid, numeric) from public, anon, authenticated;
revoke all on function public.logistics_link_payment(uuid, uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, text) from public, anon, authenticated;
grant execute on function public.logistics_set_paid_outside(uuid, numeric) to service_role;
grant execute on function public.logistics_link_payment(uuid, uuid, uuid, uuid, text, text, text, numeric, numeric, numeric, text) to service_role;

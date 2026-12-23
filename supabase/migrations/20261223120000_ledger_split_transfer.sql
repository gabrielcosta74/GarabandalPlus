-- One bank transfer can pay two things: a donation and the member's annual fee.
-- The bank movement is never changed or cut in two. Each part is a normal
-- payment (donations / pagamentos_quotas) with its own FR, and both are linked
-- to the same movement with their own amount.
--
-- Applying this migration registers nothing and issues nothing.

alter table public.pagamentos_quotas add column if not exists quota_year integer;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.pagamentos_quotas'::regclass and conname = 'pagamentos_quotas_quota_year_check'
  ) then
    alter table public.pagamentos_quotas
      add constraint pagamentos_quotas_quota_year_check check (quota_year is null or quota_year between 2000 and 2100);
  end if;
end;
$$;

comment on column public.pagamentos_quotas.quota_year is
  'Year the fee pays for, when it is not the year of the payment. Null means the year of data_pagamento.';

create or replace function public.ledger_register_split_transfer(
  p_transaction_id uuid,
  p_donation_amount numeric,
  p_quota_amount numeric,
  p_member_id uuid,
  p_quota_year integer,
  p_name text,
  p_email text,
  p_nif text,
  p_address text,
  p_zip text,
  p_city text,
  p_country text,
  p_admin_user_id uuid,
  p_actor text
) returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_movement public.bank_transactions%rowtype;
  v_member public.membros%rowtype;
  v_from date;
  v_nif text := nullif(regexp_replace(coalesce(p_nif, ''), '\D', '', 'g'), '');
  v_booking_year integer;
  v_next_fee date;
  v_reference text := 'BANK-' || left(p_transaction_id::text, 8);
  v_donation_id uuid;
  v_quota_id uuid;
begin
  -- Two clicks at the same time: the second waits here and then finds the links.
  select * into v_movement from public.bank_transactions
  where id = p_transaction_id for update;
  if not found or v_movement.amount <= 0 or v_movement.status not in ('unreviewed', 'suggested') then
    raise exception 'Movimento indisponível para dividir.' using errcode = 'P0001';
  end if;
  perform public.ledger_assert_period_open(v_movement.period);
  if exists (select 1 from public.bank_transaction_links where bank_transaction_id = p_transaction_id) then
    raise exception 'Este movimento já está associado. Reveja as ligações existentes.' using errcode = 'P0001';
  end if;

  select app_donation_fr_from into v_from from public.bank_accounts where id = v_movement.account_id;
  if v_from is null or v_movement.booking_date < v_from then
    raise exception 'A emissão pela app não está ativa para movimentos desta data. A FR destes movimentos é emitida na FACT.pt.' using errcode = 'P0001';
  end if;

  if p_donation_amount is null or p_quota_amount is null
     or p_donation_amount <= 0 or p_quota_amount <= 0
     or p_donation_amount <> round(p_donation_amount, 2) or p_quota_amount <> round(p_quota_amount, 2)
     or p_donation_amount + p_quota_amount <> v_movement.amount then
    raise exception 'As duas partes têm de somar exatamente o valor do movimento.' using errcode = 'P0001';
  end if;

  if p_admin_user_id is null
     or nullif(trim(coalesce(p_name, '')), '') is null
     or nullif(trim(coalesce(p_email, '')), '') is null
     or nullif(trim(coalesce(p_address, '')), '') is null
     or nullif(trim(coalesce(p_zip, '')), '') is null
     or nullif(trim(coalesce(p_city, '')), '') is null
     or nullif(trim(coalesce(p_country, '')), '') is null then
    raise exception 'Faltam dados fiscais.' using errcode = 'P0001';
  end if;

  select * into v_member from public.membros where id = p_member_id for update;
  if not found then
    raise exception 'Membro não encontrado.' using errcode = 'P0001';
  end if;
  if v_member.numero_socio is null then
    raise exception 'Esta pessoa ainda não é membro. Registe-a primeiro em Membros.' using errcode = 'P0001';
  end if;
  if lower(coalesce(v_member.estado_quota, '')) = 'revogado' then
    raise exception 'Este membro está revogado. Reveja a ficha antes de registar a quota.' using errcode = 'P0001';
  end if;

  v_booking_year := extract(year from v_movement.booking_date)::integer;
  if p_quota_year is null or p_quota_year not in (v_booking_year, v_booking_year + 1) then
    raise exception 'O ano da quota tem de ser % ou %.', v_booking_year, v_booking_year + 1 using errcode = 'P0001';
  end if;
  -- The fee of a year runs until 31 January of the next one.
  v_next_fee := make_date(p_quota_year + 1, 1, 31);
  if v_member.proxima_quota >= v_next_fee or exists (
    select 1 from public.pagamentos_quotas q
    where q.user_id = p_member_id and q.quota_year = p_quota_year
      and lower(coalesce(q.estado, '')) in ('pago', 'paid')
  ) then
    raise exception 'A quota de % deste membro já está paga.', p_quota_year using errcode = 'P0001';
  end if;

  insert into public.donations (
    amount_cents, currency, method, status, description, external_reference,
    donor_name, donor_email, donor_nif, donor_address, donor_zip, donor_city, donor_country,
    receipt_required, receipt_status, reviewed_at, reviewed_by, metadata
  ) values (
    round(p_donation_amount * 100)::integer, 'EUR', 'bank_transfer', 'succeeded',
    'Doação por transferência bancária', v_reference || '-D',
    trim(p_name), lower(trim(p_email)), v_nif, trim(p_address),
    trim(p_zip), trim(p_city), upper(trim(p_country)),
    v_nif is not null, case when v_nif is null then 'not_required' else 'pending' end,
    now(), p_admin_user_id,
    jsonb_build_object(
      'confirmed_via', 'contabilidade',
      'bank_transaction_id', p_transaction_id::text,
      'split_transfer', true,
      'taxIdRequested', v_nif is not null
    )
  ) returning id into v_donation_id;

  insert into public.pagamentos_quotas (
    user_id, valor, metodo_pagamento, estado, data_pagamento, quota_year, external_reference, notes,
    billing_name, billing_email, billing_nif, billing_address, billing_postal_code, billing_city, billing_country,
    billing_tax_id_requested, payment_verified_at, payment_verified_by
  ) values (
    p_member_id, p_quota_amount, 'bank_transfer', 'pago', v_movement.booking_date, p_quota_year, v_reference || '-Q',
    '[TYPE:QUOTA] Parte da transferência ' || v_reference,
    trim(p_name), lower(trim(p_email)), v_nif, trim(p_address), trim(p_zip), trim(p_city), upper(trim(p_country)),
    v_nif is not null, now(), p_admin_user_id
  ) returning id into v_quota_id;

  -- The paid-payment trigger queues both FRs. If either is missing, nothing is registered.
  if not exists (
    select 1 from public.factpt_documents d
    where d.environment = 'production' and d.source_table = 'donations'
      and d.source_id = v_donation_id and d.amount = p_donation_amount
  ) or not exists (
    select 1 from public.factpt_documents d
    where d.environment = 'production' and d.source_table = 'pagamentos_quotas' and d.source_type = 'quota'
      and d.source_id = v_quota_id and d.amount = p_quota_amount
  ) then
    raise exception 'Os dois pedidos de FR não foram criados. Nada foi registado.' using errcode = 'P0001';
  end if;

  update public.membros
  set estado_quota = 'pago', is_membro = true, proxima_quota = v_next_fee,
      city = coalesce(nullif(trim(city), ''), trim(p_city))
  where id = p_member_id;

  insert into public.bank_transaction_links (
    bank_transaction_id, target_type, target_id, amount, label, method, created_by
  ) values
    (p_transaction_id, 'donation', v_donation_id::text, p_donation_amount, 'Doação · ' || trim(p_name), 'manual', p_actor),
    (p_transaction_id, 'quota', v_quota_id::text, p_quota_amount, 'Quota ' || p_quota_year || ' · ' || trim(p_name), 'manual', p_actor);

  update public.bank_transactions
  set category_code = case when p_quota_amount > p_donation_amount then 'quota' else 'doacao' end,
      status = 'suggested', reviewed_by = p_actor, reviewed_at = now(),
      raw = coalesce(raw, '{}'::jsonb) || '{"close_when_invoiced": true}'::jsonb
  where id = p_transaction_id;

  return jsonb_build_object('donation_id', v_donation_id, 'quota_id', v_quota_id, 'next_fee', v_next_fee);
end;
$function$;

-- Closes a split movement with the FR of each part, only when both exist and
-- together are worth exactly what the bank received.
create or replace function public.ledger_approve_split_movement(p_transaction_id uuid, p_actor text)
returns text[]
language plpgsql
set search_path to ''
as $function$
declare
  v_movement public.bank_transactions%rowtype;
  v_parts integer;
  v_issued integer;
  v_total numeric;
  v_numbers text[];
begin
  select * into v_movement from public.bank_transactions
  where id = p_transaction_id for update;
  if not found then
    raise exception 'Movimento não encontrado.' using errcode = 'P0001';
  end if;
  if v_movement.status not in ('unreviewed', 'suggested') then
    raise exception 'O movimento já foi tratado.' using errcode = 'P0001';
  end if;

  select count(*), count(d.id), coalesce(sum(d.amount), 0), array_agg(d.factpt_number order by l.target_type)
  into v_parts, v_issued, v_total, v_numbers
  from public.bank_transaction_links l
  left join public.factpt_documents d
    on d.environment = 'production'
   and d.source_table = case l.target_type when 'donation' then 'donations' else 'pagamentos_quotas' end
   and d.source_id::text = l.target_id
   and d.amount = l.amount
   and d.factpt_number is not null
   and d.status in ('issued', 'email_failed')
  where l.bank_transaction_id = p_transaction_id and l.target_type in ('donation', 'quota');

  if v_parts < 2 then
    raise exception 'Este movimento não está dividido.' using errcode = 'P0001';
  end if;
  if v_issued <> v_parts then
    raise exception 'Ainda falta emitir % de % FRs deste movimento.', v_parts - v_issued, v_parts using errcode = 'P0001';
  end if;
  if v_total <> v_movement.amount then
    raise exception 'As FRs não somam o valor do movimento.' using errcode = 'P0001';
  end if;

  insert into public.bank_transaction_links (
    bank_transaction_id, target_type, target_id, label, amount, method, created_by
  )
  select p_transaction_id, 'factpt_document', d.factpt_number, d.factpt_number, l.amount, 'rule', p_actor
  from public.bank_transaction_links l
  join public.factpt_documents d
    on d.environment = 'production'
   and d.source_table = case l.target_type when 'donation' then 'donations' else 'pagamentos_quotas' end
   and d.source_id::text = l.target_id
  where l.bank_transaction_id = p_transaction_id and l.target_type in ('donation', 'quota');

  update public.bank_transactions
  set status = 'reconciled', needs_document = false, ignore_reason = null,
      reviewed_by = p_actor, reviewed_at = now(),
      raw = coalesce(raw, '{}'::jsonb) - 'close_when_invoiced'
  where id = p_transaction_id;

  return v_numbers;
end;
$function$;

-- A split movement can never be closed with a single FR. The check lives in the
-- table, so the existing approval function stays exactly as it is.
create or replace function public.ledger_guard_split_invoices()
returns trigger
language plpgsql
set search_path to ''
as $function$
declare
  v_parts integer;
  v_invoiced numeric;
begin
  if new.status <> 'reconciled' or old.status = 'reconciled' then
    return new;
  end if;
  select count(*) into v_parts from public.bank_transaction_links
  where bank_transaction_id = new.id and target_type in ('donation', 'quota');
  if v_parts < 2 then
    return new;
  end if;
  select coalesce(sum(amount), 0) into v_invoiced from public.bank_transaction_links
  where bank_transaction_id = new.id and target_type = 'factpt_document';
  if v_invoiced <> new.amount or (
    select count(*) from public.bank_transaction_links
    where bank_transaction_id = new.id and target_type = 'factpt_document'
  ) <> v_parts then
    raise exception 'Movimento dividido: só fecha com a FR de cada parte.' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

drop trigger if exists ledger_guard_split_invoices on public.bank_transactions;
create trigger ledger_guard_split_invoices
before update of status on public.bank_transactions
for each row execute function public.ledger_guard_split_invoices();

revoke all on function public.ledger_register_split_transfer(uuid, numeric, numeric, uuid, integer, text, text, text, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.ledger_approve_split_movement(uuid, text) from public, anon, authenticated;
revoke all on function public.ledger_guard_split_invoices() from public, anon, authenticated;
grant execute on function public.ledger_register_split_transfer(uuid, numeric, numeric, uuid, integer, text, text, text, text, text, text, text, uuid, text) to service_role;
grant execute on function public.ledger_approve_split_movement(uuid, text) to service_role;

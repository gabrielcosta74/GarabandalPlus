-- "FECHO TPA" / "FECHO P.SERV." lines are the daily sum of the site's MB WAY and
-- Multibanco payments. Each payment already has its own FR, so the movement is
-- linked to those FRs and never gets one of its own.
--
-- Applying this migration links nothing and issues nothing.

create or replace function public.ledger_link_terminal_close(
  p_transaction_id uuid,
  p_invoice_refs text[],
  p_actor text
) returns void
language plpgsql
set search_path to ''
as $function$
declare
  v_movement public.bank_transactions%rowtype;
  v_wanted integer;
  v_found integer;
  v_total numeric;
begin
  select * into v_movement from public.bank_transactions
  where id = p_transaction_id for update;
  if not found or v_movement.amount <= 0 or v_movement.parsed_kind <> 'tpa_close' then
    raise exception 'Este movimento não é um fecho MB WAY / Multibanco.' using errcode = 'P0001';
  end if;
  -- A close confirmed before the links existed may still receive them.
  if v_movement.status not in ('unreviewed', 'suggested') and not (
    v_movement.status = 'reconciled' and v_movement.category_code in ('fecho_tpa', 'liquidacao_reduniq')
  ) then
    raise exception 'O movimento já foi tratado.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.bank_transaction_links where bank_transaction_id = p_transaction_id) then
    raise exception 'Este movimento já tem ligações. Reabra-o antes de alterar.' using errcode = 'P0001';
  end if;

  select count(distinct ref) into v_wanted from unnest(p_invoice_refs) ref;
  if v_wanted = 0 or v_wanted <> coalesce(array_length(p_invoice_refs, 1), 0) then
    raise exception 'Indique as faturas deste fecho, sem repetir.' using errcode = 'P0001';
  end if;

  -- The amount comes from the FR itself: the app's own record, or the copy of FACT.pt for one issued by hand.
  with invoices as (
    select ref, coalesce(
      (select d.amount from public.factpt_documents d
       where d.environment = 'production' and d.factpt_number = ref and d.status in ('issued', 'email_failed') limit 1),
      (select r.gross from public.factpt_remote_documents r
       where r.doc_type = 'invoicereceipt' and r.number = regexp_replace(ref, '^FR ', '')
         and coalesce(r.payment_status, '') !~* 'cancel|anul|void|refund' limit 1)
    ) as amount
    from unnest(p_invoice_refs) ref
  ), inserted as (
    insert into public.bank_transaction_links (
      bank_transaction_id, target_type, target_id, label, amount, method, created_by
    )
    select p_transaction_id, 'factpt_document', ref, ref, amount, 'rule', p_actor
    from invoices where amount is not null
    returning amount
  )
  select count(*), coalesce(sum(amount), 0) into v_found, v_total from inserted;

  if v_found <> v_wanted then
    raise exception 'Uma das faturas não foi encontrada.' using errcode = 'P0001';
  end if;
  if v_total <> v_movement.amount then
    raise exception 'As faturas não somam o valor do fecho.' using errcode = 'P0001';
  end if;

  update public.bank_transactions
  set status = 'reconciled', category_code = 'fecho_tpa', needs_document = false,
      ignore_reason = null, reviewed_by = p_actor, reviewed_at = now()
  where id = p_transaction_id;
end;
$function$;

-- Registering a payment from one of these lines would issue a second FR for money
-- that already has one. The check lives in the table so that no path can skip it.
create or replace function public.ledger_guard_terminal_close_links()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if exists (
    select 1 from public.bank_transactions
    where id = new.bank_transaction_id and parsed_kind = 'tpa_close'
  ) then
    raise exception 'Este movimento é a soma de pagamentos do site que já têm fatura. Nada foi emitido.' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;

drop trigger if exists ledger_guard_terminal_close_links on public.bank_transaction_links;
create trigger ledger_guard_terminal_close_links
before insert or update on public.bank_transaction_links
for each row when (new.target_type in ('donation', 'quota', 'pilgrimage_payment', 'store_order'))
execute function public.ledger_guard_terminal_close_links();

revoke all on function public.ledger_link_terminal_close(uuid, text[], text) from public, anon, authenticated;
revoke all on function public.ledger_guard_terminal_close_links() from public, anon, authenticated;
grant execute on function public.ledger_link_terminal_close(uuid, text[], text) to service_role;

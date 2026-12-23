-- A bank movement may hold only the number of the FR, not the payment behind
-- it. Such a payment is used too: it must not be linked to a second movement,
-- and it must not stop the next equal instalment from being registered.
-- Patches the existing function body so other production fixes are preserved.
do $migration$
declare
  definition text;
  old_guard text := $old$and l.target_id = p.id::text
        )$old$;
  new_guard text := $new$and l.target_id = p.id::text
        )
        and not exists (
          select 1 from public.factpt_documents used_doc
          join public.bank_transaction_links used_link
            on used_link.target_type = 'factpt_document' and used_link.target_id = used_doc.factpt_number
          where used_doc.environment = 'production' and used_doc.source_table = 'pilgrimage_payments'
            and used_doc.source_id = p.id
        )$new$;
  old_link text := $old$    if v_payment.status in ('verified', 'manual', 'succeeded', 'paid') then
$old$;
  new_link text := $new$    if v_payment.status in ('verified', 'manual', 'succeeded', 'paid') then
      if exists (
        select 1 from public.factpt_documents used_doc
        join public.bank_transaction_links used_link
          on used_link.target_type = 'factpt_document' and used_link.target_id = used_doc.factpt_number
        where used_doc.environment = 'production' and used_doc.source_table = 'pilgrimage_payments'
          and used_doc.source_id = v_payment.id
      ) then
        raise exception 'A FR deste pagamento já está ligada a outro movimento do banco. Escolha outro pagamento.' using errcode = 'P0001';
      end if;
$new$;
begin
  select pg_get_functiondef('public.ledger_register_pilgrimage_transfer(uuid,uuid,uuid,uuid,text)'::regprocedure)
    into definition;
  if strpos(definition, 'used_doc') > 0 then
    return;
  end if;
  if (length(definition) - length(replace(definition, old_guard, ''))) <> length(old_guard)
     or (length(definition) - length(replace(definition, old_link, ''))) <> length(old_link) then
    raise exception 'Unrecognized ledger_register_pilgrimage_transfer body; migration stopped.';
  end if;
  execute replace(replace(definition, old_guard, new_guard), old_link, new_link);
end
$migration$;

revoke all on function public.ledger_register_pilgrimage_transfer(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ledger_register_pilgrimage_transfer(uuid, uuid, uuid, uuid, text) to service_role;

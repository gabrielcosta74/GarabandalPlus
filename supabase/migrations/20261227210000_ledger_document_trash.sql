-- Contabilidade: lixo de 30 dias para os documentos.
--
-- Um documento apagado sai de expense_documents (deixa de contar em movimentos,
-- pastas, ZIP e contabilista, sem mudar nenhuma leitura) e fica guardado aqui,
-- com as suas ligações, até ser reposto ou até passarem 30 dias. O ficheiro em
-- si não muda de sítio. Aditiva: não altera nem apaga nada do que já existe.

create table if not exists public.ledger_trashed_documents (
  id uuid primary key,
  file_name text,
  size_bytes bigint,
  sha256 text,
  folder_id uuid,
  storage_bucket text not null default 'ledger-documents',
  storage_path text not null,
  -- A linha e as ligações tal como estavam, para repor igual.
  document jsonb not null,
  links jsonb not null default '[]'::jsonb,
  trashed_by text not null,
  trashed_at timestamptz not null default now()
);
create index if not exists ledger_trashed_documents_at_idx on public.ledger_trashed_documents (trashed_at);

alter table public.ledger_trashed_documents enable row level security;
revoke all on public.ledger_trashed_documents from public, anon, authenticated;
grant select, insert, update, delete on public.ledger_trashed_documents to service_role;

-- Apagar: guarda tudo e só depois tira. Um mês fechado recusa, como já recusava.
create or replace function public.ledger_trash_document(p_id uuid, p_actor text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_doc public.expense_documents%rowtype;
  v_links jsonb;
begin
  select * into v_doc from public.expense_documents where id = p_id for update;
  if not found then
    raise exception 'Ficheiro não encontrado.' using errcode = 'P0002';
  end if;
  select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at, l.id), '[]'::jsonb) into v_links
  from public.ledger_document_links l where l.document_id = p_id;

  insert into public.ledger_trashed_documents
    (id, file_name, size_bytes, sha256, folder_id, storage_bucket, storage_path, document, links, trashed_by)
  values
    (v_doc.id, v_doc.file_name, v_doc.size_bytes, v_doc.sha256, v_doc.folder_id,
     coalesce(v_doc.storage_bucket, 'ledger-documents'), v_doc.storage_path, to_jsonb(v_doc), v_links, p_actor);
  delete from public.expense_documents where id = p_id;
  return coalesce(v_doc.file_name, 'documento');
end;
$$;

-- Repor: volta com o mesmo id, à mesma pasta e aos mesmos pagamentos. O que
-- entretanto deixou de existir (pasta, pagamento, acordo) fica de fora.
create or replace function public.ledger_restore_document(p_id uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_trash public.ledger_trashed_documents%rowtype;
  v_doc public.expense_documents%rowtype;
  v_main uuid;
begin
  select * into v_trash from public.ledger_trashed_documents where id = p_id for update;
  if not found then
    raise exception 'Este ficheiro já não está no lixo.' using errcode = 'P0002';
  end if;
  v_doc := jsonb_populate_record(null::public.expense_documents, v_trash.document);
  v_main := v_doc.bank_transaction_id;
  v_doc.bank_transaction_id := null;
  if not exists (select 1 from public.ledger_folders f where f.id = v_doc.folder_id) then
    v_doc.folder_id := null;
  end if;
  if not exists (select 1 from public.supplier_agreements a where a.id = v_doc.agreement_id) then
    v_doc.agreement_id := null;
  end if;
  insert into public.expense_documents select v_doc.*;

  insert into public.ledger_document_links
  select l.* from jsonb_populate_recordset(null::public.ledger_document_links, v_trash.links) l
  where l.bank_transaction_id is null
     or exists (select 1 from public.bank_transactions b where b.id = l.bank_transaction_id);

  -- O pagamento principal: o que era, ou o primeiro que ainda exista.
  select l.bank_transaction_id into v_main
  from public.ledger_document_links l
  where l.document_id = p_id and l.target_type = 'bank_transaction'
  order by (l.bank_transaction_id = v_main) desc nulls last, l.created_at limit 1;
  if v_main is not null then
    update public.expense_documents set bank_transaction_id = v_main where id = p_id;
  end if;

  delete from public.ledger_trashed_documents where id = p_id;
  return coalesce(v_doc.file_name, 'documento');
end;
$$;

revoke all on function public.ledger_trash_document(uuid, text) from public, anon, authenticated;
revoke all on function public.ledger_restore_document(uuid) from public, anon, authenticated;
grant execute on function public.ledger_trash_document(uuid, text) to service_role;
grant execute on function public.ledger_restore_document(uuid) to service_role;

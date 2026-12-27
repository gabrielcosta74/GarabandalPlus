-- The FACT.pt series change every year. Each letter (D, Q, L) now has the year
-- its API key is linked to; documents only go out while that year is the
-- current one in Lisbon. On 1 January emission therefore stops by itself, the
-- payments keep queueing, and it resumes when the admin confirms the change.
-- A payment from an earlier year never goes out by itself: the admin invoices
-- it by hand on FACT.pt.

create table if not exists public.factpt_series (
  letter text primary key check (letter in ('D', 'Q', 'L')),
  year integer not null check (year between 2026 and 2099),
  activated_at timestamptz not null default now(),
  activated_by text,
  -- Null until the first FR of the year came out with the right number.
  verified_at timestamptz,
  first_number text,
  -- Set when an FR came out in another series: nothing else goes out.
  problem_number text,
  problem_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.factpt_series enable row level security;
revoke all on table public.factpt_series from public, anon, authenticated;
grant select, insert, update on table public.factpt_series to service_role;

insert into public.factpt_series (letter, year, verified_at)
values ('D', 2026, now()), ('Q', 2026, now()), ('L', 2026, now())
on conflict (letter) do nothing;

alter table public.factpt_settings
  add column if not exists emission_paused_at timestamptz,
  add column if not exists emission_paused_by text;

-- Any year, always with the letter of the payment's origin.
alter table public.factpt_documents
  drop constraint if exists factpt_documents_series_code_check,
  drop constraint if exists factpt_documents_credential_alias_check,
  drop constraint if exists factpt_documents_series_source_check;
alter table public.factpt_documents
  add constraint factpt_documents_series_code_check check (series_code ~ '^20[0-9]{2}[QLD]$'),
  add constraint factpt_documents_credential_alias_check check (credential_alias = series_code),
  add constraint factpt_documents_series_source_check check (
    right(series_code, 1) = case source_type when 'quota' then 'Q' when 'store' then 'L' else 'D' end
  );
alter table public.factpt_clients
  drop constraint if exists factpt_clients_credential_alias_check;
alter table public.factpt_clients
  add constraint factpt_clients_credential_alias_check check (credential_alias ~ '^20[0-9]{2}[QLD]$');

create or replace function public.factpt_lisbon_year()
returns integer language sql stable set search_path to ''
as $$ select extract(year from (pg_catalog.now() at time zone 'Europe/Lisbon'))::integer $$;
revoke all on function public.factpt_lisbon_year() from public, anon, authenticated;
grant execute on function public.factpt_lisbon_year() to service_role;

-- The payment trigger still writes the 2026 code. This puts the right year on
-- the request without touching that function. It only relabels: it never refuses,
-- because a refusal here would undo the customer's payment.
create or replace function factpt_private.assign_series()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_year integer;
begin
  if new.environment = 'production' and new.factpt_document_id is null then
    select greatest(series.year, public.factpt_lisbon_year()) into v_year
    from public.factpt_series as series
    where series.letter = pg_catalog.right(new.series_code, 1);
    if v_year is not null then
      new.series_code := v_year::text || pg_catalog.right(new.series_code, 1);
      new.credential_alias := new.series_code;
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function factpt_private.assign_series() from public, anon, authenticated;

drop trigger if exists factpt_documents_assign_series on public.factpt_documents;
create trigger factpt_documents_assign_series
before insert on public.factpt_documents
for each row execute function factpt_private.assign_series();

create or replace function public.claim_factpt_documents(
  p_limit integer default 10,
  p_stale_after_seconds integer default 900,
  p_environment text default 'sandbox'::text
)
returns setof public.factpt_documents
language plpgsql
set search_path to ''
as $function$
declare
  v_year integer := public.factpt_lisbon_year();
  v_paused boolean := false;
begin
  if p_limit is null or p_limit < 1 or p_limit > 25 then
    raise exception 'p_limit must be between 1 and 25';
  end if;

  if p_stale_after_seconds is null
     or p_stale_after_seconds < 60
     or p_stale_after_seconds > 86400 then
    raise exception 'p_stale_after_seconds must be between 60 and 86400';
  end if;

  if p_environment not in ('sandbox', 'production') then
    raise exception 'Unsupported FACT.pt environment';
  end if;

  if p_environment = 'production' then
    -- One claim at a time: two workers must not both send a "first" FR.
    perform 1 from public.factpt_series order by letter for update;
    select settings.emission_paused_at is not null into v_paused
    from public.factpt_settings as settings
    where settings.environment = 'production';
    v_paused := coalesce(v_paused, false);

    -- Runs even while the emission is stopped, so the list is ready on 1 January.
    update public.factpt_documents as documents
    set
      status = 'awaiting_approval',
      last_error_code = 'previous_year_payment',
      last_error = 'Pagamento de um ano anterior. Emita esta FR à mão na FACT.pt.',
      review_prepared_at = null,
      approved_at = null,
      approved_by = null,
      approved_snapshot_hash = null,
      processing_started_at = null
    where documents.environment = 'production'
      and documents.status = 'pending'
      and documents.factpt_document_id is null
      and extract(year from (documents.payment_confirmed_at at time zone 'Europe/Lisbon')) < v_year;
  end if;

  -- A stale worker that was only resending an already-issued PDF is safe to
  -- retry as email-only work. It must never fall into the emission path.
  update public.factpt_documents as documents
  set
    status = 'email_failed',
    last_error_code = 'stale_email_processing_retry',
    last_error = 'O worker terminou durante o reenvio do PDF; será repetido apenas o email.',
    next_attempt_at = pg_catalog.now(),
    processing_started_at = null
  where documents.environment = p_environment
    and documents.status = 'processing'
    and documents.factpt_document_id is not null
    and documents.factpt_number is not null
    and documents.issued_at is not null
    and (
      documents.processing_started_at is null
      or documents.processing_started_at
        <= pg_catalog.now() - pg_catalog.make_interval(
          secs => p_stale_after_seconds
        )
    );

  -- A stale emission is ambiguous because the remote API may have accepted
  -- the identifierId before the local worker stopped.
  update public.factpt_documents as documents
  set
    status = 'failed',
    last_error_code = 'stale_processing_reconciliation_required',
    last_error = concat(
      'O worker terminou durante o processamento. ',
      'Confirmar na FACT.pt se o identifierId já foi emitido antes de repetir.'
    ),
    processing_started_at = null
  where documents.environment = p_environment
    and documents.status = 'processing'
    and documents.factpt_document_id is null
    and (
      documents.processing_started_at is null
      or documents.processing_started_at
        <= pg_catalog.now() - pg_catalog.make_interval(
          secs => p_stale_after_seconds
        )
    );

  return query
  with waiting as (
    select
      documents.id,
      series.verified_at,
      pg_catalog.row_number() over (
        partition by series.letter
        order by documents.payment_confirmed_at, documents.created_at, documents.id
      ) as place
    from public.factpt_documents as documents
    join public.factpt_series as series
      on series.letter = pg_catalog.right(documents.series_code, 1)
    where p_environment = 'production'
      and not v_paused
      and documents.environment = 'production'
      and documents.status = 'pending'
      and documents.next_attempt_at <= pg_catalog.now()
      and series.year = v_year
      and series.problem_at is null
      -- Until the first FR proves the series, only one may be out at a time.
      and (
        series.verified_at is not null
        or not exists (
          select 1 from public.factpt_documents as first_document
          where first_document.environment = 'production'
            and first_document.series_code = series.year::text || series.letter
            and (
              (first_document.status = 'processing' and first_document.factpt_document_id is null)
              -- One registered by hand has no FACT.pt id and proves nothing.
              or (first_document.factpt_document_id is not null and first_document.issued_at >= series.activated_at)
              or (
                first_document.last_error_code like '%reconciliation_required'
                and first_document.updated_at >= series.activated_at
              )
            )
        )
      )
  ), candidates as (
    select documents.id
    from public.factpt_documents as documents
    where documents.environment = p_environment
      and documents.next_attempt_at <= pg_catalog.now()
      and (
        (
          documents.status = 'pending'
          and (
            p_environment <> 'production'
            or documents.id in (
              select waiting.id from waiting
              where waiting.verified_at is not null or waiting.place = 1
            )
          )
        )
        or (
          documents.status = 'email_failed'
          and documents.email_attempt_count < 5
          and documents.factpt_document_id is not null
          and documents.factpt_number is not null
          and documents.issued_at is not null
        )
      )
    order by documents.payment_confirmed_at, documents.created_at
    for update skip locked
    limit p_limit
  )
  update public.factpt_documents as documents
  set
    status = 'processing',
    processing_started_at = pg_catalog.now(),
    attempt_count = documents.attempt_count + 1,
    -- Approved or queued with another code: it goes out in this year's series.
    series_code = case
      when p_environment = 'production' and documents.factpt_document_id is null
        then v_year::text || pg_catalog.right(documents.series_code, 1)
      else documents.series_code
    end,
    credential_alias = case
      when p_environment = 'production' and documents.factpt_document_id is null
        then v_year::text || pg_catalog.right(documents.series_code, 1)
      else documents.credential_alias
    end
  from candidates
  where documents.id = candidates.id
  returning documents.*;
end;
$function$;
revoke all on function public.claim_factpt_documents(integer, integer, text) from public, anon, authenticated;
grant execute on function public.claim_factpt_documents(integer, integer, text) to service_role;

-- Money received at the end of December may only be invoiced (by hand) in January.
create or replace function public.ledger_approve_movement(
  p_transaction_id uuid,
  p_category_code text,
  p_invoice_ref text,
  p_invoice_method text,
  p_actor text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_movement public.bank_transactions%rowtype;
  v_category public.ledger_categories%rowtype;
  v_linked_payment text;
begin
  select * into v_movement from public.bank_transactions
  where id = p_transaction_id for update;
  if not found then
    raise exception 'Movimento não encontrado.' using errcode = 'P0001';
  end if;
  if v_movement.status not in ('unreviewed', 'suggested') then
    raise exception 'O movimento já foi tratado.' using errcode = 'P0001';
  end if;

  select * into v_category from public.ledger_categories
  where code = p_category_code and active = true;
  if not found then
    raise exception 'Categoria inválida.' using errcode = 'P0001';
  end if;
  if v_category.direction <> 'both'
     and (v_movement.amount > 0) <> (v_category.direction = 'in') then
    raise exception 'Categoria incompatível com o sentido do movimento.' using errcode = 'P0001';
  end if;
  if v_movement.amount > 0 and v_category.requires_invoice
     and nullif(p_invoice_ref, '') is null then
    raise exception 'Falta a fatura-recibo.' using errcode = 'P0001';
  end if;
  if p_invoice_ref is not null and (v_movement.amount <= 0 or not v_category.requires_invoice) then
    raise exception 'A categoria não aceita uma FR individual.' using errcode = 'P0001';
  end if;
  if p_invoice_ref is not null and p_invoice_ref !~ (
    '^FR (' || to_char(v_movement.booking_date, 'YYYY') || '|' ||
    to_char(v_movement.booking_date + interval '1 year', 'YYYY') || ')' ||
    case p_category_code
      when 'doacao' then 'D'
      when 'peregrinacao' then 'D'
      when 'quota' then 'Q'
      when 'loja' then 'L'
      else '?' end || '/[1-9][0-9]*$'
  ) then
    raise exception 'Série ou formato da FR inválido.' using errcode = 'P0001';
  end if;

  select target_id into v_linked_payment from public.bank_transaction_links
  where bank_transaction_id = p_transaction_id and target_type = 'pilgrimage_payment'
  limit 1;
  if v_linked_payment is not null and (
    p_category_code <> 'peregrinacao' or not exists (
      select 1 from public.factpt_documents d
      where d.environment = 'production' and d.source_table = 'pilgrimage_payments'
        and d.source_id = v_linked_payment::uuid and d.factpt_number = p_invoice_ref
        and d.amount = v_movement.amount
        and d.status in ('issued', 'email_failed')
    )
  ) then
    raise exception 'A FR deve pertencer ao pagamento de peregrinação já associado.' using errcode = 'P0001';
  end if;

  if p_invoice_ref is not null then
    insert into public.bank_transaction_links (
      bank_transaction_id, target_type, target_id, label, amount, method, created_by
    ) values (
      p_transaction_id, 'factpt_document', p_invoice_ref, p_invoice_ref,
      abs(v_movement.amount), p_invoice_method, p_actor
    );
  end if;

  update public.bank_transactions
  set status = 'reconciled', category_code = p_category_code,
      needs_document = v_category.requires_document,
      ignore_reason = null, reviewed_by = p_actor, reviewed_at = now()
  where id = p_transaction_id;
end;
$$;

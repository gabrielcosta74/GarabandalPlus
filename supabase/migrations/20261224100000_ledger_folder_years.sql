-- Contabilidade: cada ano com as suas 8 áreas fixas, criadas sozinhas, e as
-- 22 pastas importadas em 11/11 arrumadas dentro de 2026.
--
-- Aditiva: nenhum ficheiro é copiado, movido no armazenamento ou apagado. As
-- pastas mantêm o id, por isso os ficheiros continuam dentro delas; só mudam
-- de nome e de pasta-mãe. A pasta importada «contabilidade-apostolado» só sai
-- se ficar vazia. Não toca em movimentos, pagamentos nem faturas.

-- ---------------------------------------------------------------------------
-- Ano e área
-- ---------------------------------------------------------------------------
alter table public.ledger_folders add column if not exists year smallint;
alter table public.ledger_folders add column if not exists area text;

-- year sozinho = pasta do ano; year + area = uma das 8 áreas; nenhum = pasta livre.
alter table public.ledger_folders drop constraint if exists ledger_folders_year_area_check;
alter table public.ledger_folders add constraint ledger_folders_year_area_check check (
  (year is null and area is null)
  or (year between 2000 and 2100 and area is null and parent_id is null)
  or (year between 2000 and 2100 and parent_id is not null and area in (
    'viagens', 'casa', 'software', 'pessoas', 'impostos', 'banco', 'compras', 'doacoes'))
);
create unique index if not exists ledger_folders_year_area_uidx
  on public.ledger_folders (year, coalesce(area, '')) where year is not null;

-- Same guard as before, plus: years and areas never change by hand.
create or replace function public.ledger_guard_folder()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cursor uuid := new.parent_id;
  v_depth int := 0;
begin
  if tg_op = 'UPDATE' and old.year is not null
     and (new.year, new.area, new.parent_id, new.name) is distinct from (old.year, old.area, old.parent_id, old.name) then
    raise exception 'As pastas do ano e as suas 8 áreas são fixas.' using errcode = 'P0001';
  end if;
  while v_cursor is not null loop
    if v_cursor = new.id then
      raise exception 'Uma pasta não pode ficar dentro de si própria.' using errcode = 'P0001';
    end if;
    v_depth := v_depth + 1;
    if v_depth > 20 then
      raise exception 'Demasiados níveis de pastas.' using errcode = 'P0001';
    end if;
    select parent_id into v_cursor from public.ledger_folders where id = v_cursor;
  end loop;
  new.name := btrim(new.name);
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.ledger_guard_folder_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.year is not null then
    raise exception 'As pastas do ano e as suas 8 áreas não se apagam.' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

drop trigger if exists ledger_guard_folder_delete on public.ledger_folders;
create trigger ledger_guard_folder_delete
  before delete on public.ledger_folders
  for each row execute function public.ledger_guard_folder_delete();

-- Creates the year and its areas once; calling it again changes nothing.
-- The names are mirrored in src/lib/ledger/areas.ts (checked by a test).
create or replace function public.ledger_ensure_year(p_year integer)
returns table (area text, id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_year_id uuid;
begin
  if p_year is null or p_year not between 2000 and 2100 then
    raise exception 'Ano inválido.' using errcode = 'P0001';
  end if;
  insert into public.ledger_folders (name, year, created_by)
  values (p_year::text, p_year, 'sistema')
  on conflict do nothing;
  select f.id into v_year_id from public.ledger_folders f where f.year = p_year and f.area is null;
  if v_year_id is null then
    raise exception 'Já existe uma pasta chamada %. Mude-lhe o nome primeiro.', p_year using errcode = 'P0001';
  end if;
  insert into public.ledger_folders (parent_id, name, year, area, created_by)
  select v_year_id, a.name, p_year, a.code, 'sistema'
  from (values
    ('viagens', 'Viagens e peregrinações'),
    ('casa', 'Casa de S. Mamés'),
    ('software', 'Software e comunicações'),
    ('pessoas', 'Pessoas'),
    ('impostos', 'Contabilidade e impostos'),
    ('banco', 'Banco e pagamentos'),
    ('compras', 'Compras e outros'),
    ('doacoes', 'Doações e devoluções')
  ) as a(code, name)
  on conflict do nothing;
  return query select f.area, f.id from public.ledger_folders f where f.year = p_year and f.area is not null;
end;
$$;

revoke all on function public.ledger_guard_folder_delete() from public, anon, authenticated;
revoke all on function public.ledger_ensure_year(integer) from public, anon, authenticated;
grant execute on function public.ledger_ensure_year(integer) to service_role;

-- ---------------------------------------------------------------------------
-- As pastas importadas entram nas áreas de 2026
-- ---------------------------------------------------------------------------
do $$
declare
  v_root uuid;
  v_before bigint;
  v_after bigint;
begin
  perform public.ledger_ensure_year(2026);
  select f.id into v_root from public.ledger_folders f
  where f.parent_id is null and f.year is null and lower(f.name) = 'contabilidade-apostolado';
  if v_root is null then return; end if;
  select count(*) into v_before from public.expense_documents where folder_id is not null;

  -- The accented letters are wildcards: some names came decomposed from Storage.
  update public.ledger_folders f
  set parent_id = target.id, name = m.new_name
  from (values
    ('FT-HOTEIS-REST', 'viagens', 'Hotéis e restaurantes'),
    ('FT-A%REO', 'viagens', 'Aéreo'),
    ('FT-TRANSPORTES TERRESTRES', 'viagens', 'Transportes terrestres'),
    ('FT-CASA S.MAMES', 'casa', 'Faturas da casa'),
    ('FT-VODAFONE', 'software', 'Vodafone'),
    ('FT- RAILWAY', 'software', 'Railway'),
    ('FT-RESEND', 'software', 'Resend'),
    ('FT-SUPABASE', 'software', 'Supabase'),
    ('FT-WEBNODE', 'software', 'Webnode'),
    ('FT-GOFACT', 'software', 'GoFact'),
    ('FT-MOBBIN', 'software', 'Mobbin'),
    ('RECIBOS VERDES', 'pessoas', 'Recibos verdes'),
    ('SEGURO DE TRABALHO', 'pessoas', 'Seguro de trabalho'),
    ('RECIBOS DE VENCIMENTO', 'pessoas', 'Recibos de vencimento'),
    ('FT-CONTABILIDADE', 'impostos', 'Contabilidade'),
    ('RETEN%O IRS', 'impostos', 'Retenção de IRS'),
    ('IVA', 'impostos', 'IVA'),
    ('SEGURAN%A SOCIAL', 'impostos', 'Segurança Social'),
    ('FT-REDUNIQ', 'banco', 'Reduniq'),
    ('FT-COMPRAS ONLINE', 'compras', 'Compras online'),
    ('LEIL%ES', 'doacoes', 'Leilões'),
    ('NOTAS DE CR%DITO', 'doacoes', 'Notas de crédito')
  ) as m(old_name, area, new_name)
  join public.ledger_folders target on target.year = 2026 and target.area = m.area
  where f.parent_id = v_root and f.name like m.old_name;

  select count(*) into v_after from public.expense_documents where folder_id is not null;
  if v_after <> v_before then
    raise exception 'A arrumação mudou o número de ficheiros em pastas (% para %).', v_before, v_after;
  end if;

  delete from public.ledger_folders f
  where f.id = v_root
    and not exists (select 1 from public.ledger_folders c where c.parent_id = v_root)
    and not exists (select 1 from public.expense_documents d where d.folder_id = v_root);
end;
$$;

-- Notas do admin na ficha de cada membro. Só o servidor lê e escreve.
-- Só acrescenta: não muda membros nem pagamentos.
create table public.member_notes (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.membros(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  author_email text not null,
  created_at timestamptz not null default now()
);

create index member_notes_member_idx on public.member_notes (member_id, created_at desc);

alter table public.member_notes enable row level security;
revoke all on table public.member_notes from public, anon, authenticated;
grant select, insert, delete on table public.member_notes to service_role;

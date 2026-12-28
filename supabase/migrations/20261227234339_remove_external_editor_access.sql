-- One outside address could still write events and pilgrimages without being an admin.
-- The panel writes through the server, so nobody else depended on these rules.
drop policy if exists "Permitir delete para admin" on public.eventos;
drop policy if exists "Permitir insert para admin" on public.eventos;
drop policy if exists "Permitir update para admin" on public.eventos;
drop policy if exists "Permitir atualização por admin" on public.peregrinacoes;
drop policy if exists "Permitir eliminação por admin" on public.peregrinacoes;
drop policy if exists "insert_pere" on public.peregrinacoes;
alter policy "Admin full access to waitlists" on public.pilgrimage_waitlists
  using ((select public.is_admin()));

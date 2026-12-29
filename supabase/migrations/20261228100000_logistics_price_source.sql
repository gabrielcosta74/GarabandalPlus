-- Logística: de onde vem cada preço e o que ele já inclui.
-- Só acrescenta colunas; nada do que existe muda.
--   price_source: 'estimate' (conta nossa) | 'supplier' (preço dado pelo fornecedor)
--                 null = ainda não se disse; a app deduz pelo estado da reserva.
--   includes:     chaves curtas ('tax', 'water', 'wine', …)
alter table public.pilgrimage_hotel_stays
  add column if not exists price_source text check (price_source in ('estimate', 'supplier')),
  add column if not exists includes text[] not null default '{}';

alter table public.pilgrimage_costs
  add column if not exists price_source text check (price_source in ('estimate', 'supplier')),
  add column if not exists includes text[] not null default '{}';

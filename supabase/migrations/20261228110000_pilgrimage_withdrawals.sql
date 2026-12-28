-- Desistências: o dinheiro que fica de quem pagou e saiu da peregrinação.
--
-- Eliminar uma reserva apaga também os pagamentos dela, por isso o que ficou
-- desaparecia das contas. Aqui guarda-se só o resumo (nome, pago, devolvido).
-- Só acrescenta: não muda reservas, pagamentos nem faturas que já existem.

create table if not exists public.pilgrimage_withdrawals (
  id uuid primary key default gen_random_uuid(),
  pilgrimage_id uuid not null references public.pilgrimages(id) on delete cascade,
  -- A reserva já não existe, por isso não há ligação; serve para não repetir.
  booking_id uuid unique,
  name text not null,
  people integer not null default 1 check (people > 0),
  paid_amount numeric(12, 2) not null check (paid_amount >= 0),
  refunded_amount numeric(12, 2) not null default 0 check (refunded_amount >= 0),
  left_on date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pilgrimage_withdrawals_refund_check check (refunded_amount <= paid_amount)
);
create index if not exists pilgrimage_withdrawals_trip_idx on public.pilgrimage_withdrawals(pilgrimage_id);

drop trigger if exists pilgrimage_withdrawals_touch on public.pilgrimage_withdrawals;
create trigger pilgrimage_withdrawals_touch before update on public.pilgrimage_withdrawals
  for each row execute function public.touch_updated_at();

-- Só o servidor (rotas de admin) lê e escreve.
alter table public.pilgrimage_withdrawals enable row level security;
revoke all on public.pilgrimage_withdrawals from anon, authenticated;
grant select, insert, update, delete on public.pilgrimage_withdrawals to service_role;

-- Guarda o que ficou e elimina a reserva, as duas coisas ou nenhuma.
create or replace function public.withdraw_booking(p_booking uuid, p_refunded numeric default 0)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_paid numeric(12, 2);
  v_name text;
  v_people integer;
  v_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found then raise exception 'A reserva já não existe.'; end if;

  -- O que está confirmado e não apagado; em reservas antigas o total pago
  -- só está escrito na própria reserva, e é esse que o admin vê no ecrã.
  select coalesce(sum(amount), 0) into v_paid
    from public.pilgrimage_payments
    where booking_id = p_booking and status = 'verified' and coalesce(deleted, false) = false;
  v_paid := greatest(v_paid, coalesce(v_booking.paid_amount, 0));
  if coalesce(p_refunded, 0) < 0 or coalesce(p_refunded, 0) > v_paid then
    raise exception 'O valor devolvido não pode ser maior do que o pago.';
  end if;

  select count(*), string_agg(nullif(trim(full_name), ''), ', ' order by created_at, id)
    into v_people, v_name
    from public.pilgrims where booking_id = p_booking;

  insert into public.pilgrimage_withdrawals
    (pilgrimage_id, booking_id, name, people, paid_amount, refunded_amount, left_on)
  values
    (v_booking.pilgrimage_id, p_booking, coalesce(v_name, 'Sem nome'), greatest(v_people, 1),
     v_paid, coalesce(p_refunded, 0), (now() at time zone 'Europe/Lisbon')::date)
  returning id into v_id;

  delete from public.bookings where id = p_booking;
  return v_id;
end;
$$;
revoke all on function public.withdraw_booking(uuid, numeric) from public, anon, authenticated;
grant execute on function public.withdraw_booking(uuid, numeric) to service_role;

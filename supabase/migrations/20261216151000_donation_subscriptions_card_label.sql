-- Marca, 4 últimos dígitos e validade, só para a pessoa reconhecer o cartão.
alter table public.donation_subscriptions add column card jsonb;

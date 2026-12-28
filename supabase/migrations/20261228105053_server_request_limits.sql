-- Counters shared by the whole site: how many login emails an address gets, and which
-- login links were already used. Only hashes are kept: no address, IP or link.
create table public.server_request_limits (
  bucket text primary key check (bucket ~ '^[0-9a-f]{64}$'),
  hits integer not null check (hits > 0),
  expires_at timestamptz not null
);
create index server_request_limits_expiry on public.server_request_limits (expires_at);
alter table public.server_request_limits enable row level security;
revoke all on public.server_request_limits from public, anon, authenticated;
grant select, insert, update, delete on public.server_request_limits to service_role;

-- 0 when there is room; otherwise the seconds to wait. One statement, so two requests
-- at the same moment can never both take the last place.
create function public.take_server_request_slot(p_bucket text, p_seconds integer, p_limit integer)
returns integer language plpgsql security invoker set search_path = ''
as $$
declare
  moment timestamptz := clock_timestamp();
  wait_seconds integer;
begin
  if p_limit is null or p_limit not between 1 and 10000
      or p_seconds is null or p_seconds not between 1 and 7776000 then
    raise exception 'Invalid request window';
  end if;
  if random() < 0.02 then
    delete from public.server_request_limits where bucket in (
      select old.bucket from public.server_request_limits old
      where old.expires_at <= moment order by old.expires_at limit 100 for update skip locked
    );
  end if;
  insert into public.server_request_limits as slot (bucket, hits, expires_at)
    values (p_bucket, 1, moment + make_interval(secs => p_seconds))
  on conflict (bucket) do update set
    hits = case when slot.expires_at <= moment then 1 else least(slot.hits + 1, p_limit + 1) end,
    expires_at = case when slot.expires_at <= moment then excluded.expires_at else slot.expires_at end
  returning case when slot.hits <= p_limit then 0
    else greatest(1, ceil(extract(epoch from (slot.expires_at - moment)))::integer) end into wait_seconds;
  return wait_seconds;
end;
$$;
revoke all on function public.take_server_request_slot(text, integer, integer) from public, anon, authenticated;
grant execute on function public.take_server_request_slot(text, integer, integer) to service_role;

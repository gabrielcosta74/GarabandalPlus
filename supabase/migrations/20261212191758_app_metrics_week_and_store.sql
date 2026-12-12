-- Store reports are entered as daily aggregates. A missing row is not a zero.
create table public.app_store_daily (
  day date not null,
  platform text not null check (platform in ('ios','android')),
  acquisitions integer not null check (acquisitions >= 0),
  imported_at timestamptz not null default now(),
  imported_by uuid not null,
  primary key (day,platform)
);
alter table public.app_store_daily enable row level security;
revoke all on public.app_store_daily from public, anon, authenticated;
grant select,insert,update on public.app_store_daily to service_role;

-- Two complete seven-day windows. First activity is always global. D7 is
-- assigned to the week of the return opportunity, not the week of creation.
create function public.app_weekly_decisions(p_platform text default null,
  p_version text default null, p_audience text default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
with bounds as (
  select (now() at time zone 'Europe/Lisbon')::date as today
), days as (
  select device_id,d,min(d) over(partition by device_id) as first_day,
    bool_or(matches) as matches, bool_or(prayed) as prayed,
    count(*) filter(where prayed and matches) as prayers
  from (
    select device_id, (occurred_at at time zone 'Europe/Lisbon')::date as d,
      event='prayer_complete' as prayed,
      (p_platform is null or platform=p_platform)
      and (p_version is null or app_version=p_version)
      and (p_audience is null or case p_audience
        when 'guest' then user_id is null
        when 'member' then member is true
        when 'rezar_plus' then rezar_plus is true
        when 'free' then user_id is not null and member is not true and rezar_plus is not true
        else false end) as matches
    from public.app_events cross join bounds where not is_dev and platform in ('ios','android')
      and occurred_at < today::timestamp at time zone 'Europe/Lisbon'
  ) e group by device_id,d
), periods as (
  select today-7 as since from bounds union all select today-14 from bounds
), per_device as (
  select since,device_id,
    bool_or(matches and d>=since) as active,
    bool_or(matches and d=first_day and d>=since) as fresh,
    bool_or(matches and d=first_day and d>=since and prayed) as activated,
    count(*) filter(where d>=since and prayers>0) as frequency,
    sum(prayers) filter(where d>=since) as volume,
    bool_or(matches and d=first_day and d<since) as eligible,
    bool_or(d=first_day+7 and d>=since) as returned
  from periods join days on d between since-7 and since+6 group by since,device_id
), weeks as (
  select since, count(*) filter(where active) as active, count(*) filter(where fresh) as fresh,
    count(*) filter(where activated) as activated, count(*) filter(where frequency>=3) as habit,
    count(*) filter(where frequency>=1) as praying, coalesce(sum(volume),0) as prayers,
    count(*) filter(where eligible) as eligible, count(*) filter(where eligible and returned) as returned
  from periods left join per_device using(since) group by since
)
select jsonb_agg(to_jsonb(w) order by since desc) from weeks w;
$$;
revoke all on function public.app_weekly_decisions(text,text,text) from public,anon,authenticated;
grant execute on function public.app_weekly_decisions(text,text,text) to service_role;

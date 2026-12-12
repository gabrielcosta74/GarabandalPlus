-- Only server-side reports may use this aggregate. No device or account IDs in the result.
create function public.app_retention_metrics(
  p_days integer default 30, p_platform text default null,
  p_version text default null, p_audience text default null
) returns jsonb language sql stable security invoker set search_path = '' as $$
with bounds as (
  select (now() at time zone 'Europe/Lisbon')::date as today,
         least(365,greatest(1,p_days)) as days
), events as (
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
    from public.app_events cross join bounds
   where not is_dev and platform in ('android','ios')
     and occurred_at < today::timestamp at time zone 'Europe/Lisbon'
), daily as materialized (
  select device_id,d,min(d) over(partition by device_id) as first_day,
         bool_or(prayed) as prayed, bool_or(matches) as matches, bool_or(prayed and matches) as filtered_prayer
    from events group by device_id,d
), cohort as (
  select device_id,first_day,bool_or(prayed and d=first_day) as activated,
         bool_or(d=first_day+1) as d1,bool_or(d=first_day+7) as d7,bool_or(d=first_day+30) as d30
    from daily cross join bounds where first_day>=today-days
    group by device_id,first_day having bool_or(matches and d=first_day)
), groups as (
  select activated, count(*) as devices,
    count(*) filter(where first_day+1<today) as base1,count(*) filter(where d1) as day1,
    count(*) filter(where first_day+7<today) as base7,count(*) filter(where d7) as day7,
    count(*) filter(where first_day+30<today) as base30,count(*) filter(where d30) as day30
  from cohort cross join bounds group by grouping sets ((),(activated))
), weeks as (
  select device_id, d>=today-7 as recent,count(*) filter(where filtered_prayer) as prayer_days
    from daily cross join bounds where matches and d>=today-14 group by 1,2
)
select jsonb_build_object(
  'start',today-days, 'end',today-1,
  'cohorts',(select jsonb_agg(to_jsonb(g) order by activated desc nulls first) from groups g),
  'habit',(select count(*) from weeks where recent and prayer_days>=3),
  'previousHabit',(select count(*) from weeks where not recent and prayer_days>=3),
  'active',(select count(*) from weeks where recent),
  'previousActive',(select count(*) from weeks where not recent)
) from bounds;
$$;
revoke all on function public.app_retention_metrics(integer,text,text,text) from public, anon, authenticated;
grant execute on function public.app_retention_metrics(integer,text,text,text) to service_role;

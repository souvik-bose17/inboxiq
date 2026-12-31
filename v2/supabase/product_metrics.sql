-- Invoker rights plus explicit account filter. Existing opt-in events only.
create or replace function public.iq_activity() returns jsonb
language sql stable security invoker set search_path='' as $$
with clock as (select (now() at time zone 'UTC')::date d),
base as (select action, (at_time at time zone 'UTC')::date event_day
 from public.events,clock where owner=(select auth.uid())
 and at_time>=((d-55)::timestamp at time zone 'UTC') and at_time<=now()),
weekly as (select n, d-7*n-6 as start_day,
 count(action) actions, count(distinct event_day) active_days,
 count(*) filter(where action='Generated') generated,
 count(*) filter(where action='Copied') copied
 from clock cross join generate_series(0,7) n left join base on event_day between d-7*n-6 and d-7*n
 group by n,d),
features as (select action,count(*) uses,count(distinct event_day) days from base,clock where event_day>=d-27 group by action)
select jsonb_build_object('weeks',(select jsonb_agg(weekly order by n desc) from weekly),
'features',coalesce((select jsonb_agg(features order by uses desc,action) from features),'[]'));
$$;
revoke execute on function public.iq_activity() from public,anon;
grant execute on function public.iq_activity() to authenticated;

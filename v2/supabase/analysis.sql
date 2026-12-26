-- Event adoption and first observed activation by signed-in account.
with activity as (
 select owner,min(at_time) as first_seen,min(at_time) filter(where action='Generated') as first_generation,
 count(*) filter(where action='Copied') as copies
 from public.events group by owner
)
select date_trunc('week',first_seen) as cohort,count(*) accounts,
count(first_generation) generated,sum(copies) copies,
avg(first_generation-first_seen) time_to_generation
from activity group by 1 order by 1;
-- Day seven return among mature cohorts. Events are opt-in.
with sessions as (
 select distinct owner,(at_time at time zone 'UTC')::date as day from public.events
), cohorts as (
 select owner,min(day) as joined from sessions group by owner
)
select joined,count(*) users_seen,count(s.owner) returned,
round(count(s.owner)::numeric/count(*),3) retention
from cohorts c left join sessions s on s.owner=c.owner and s.day=c.joined+7
where joined < (now() at time zone 'UTC')::date-7 group by 1 order by 1;

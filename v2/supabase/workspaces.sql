create table public.workspaces (
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 slot smallint not null check(slot between 1 and 10),
 title text not null check(length(trim(title)) between 1 and 80),
 saved_at timestamptz not null default now(),
 payload jsonb not null check (jsonb_typeof(payload)='object' and payload @> '{"version":1}' and octet_length(payload::text)<=3000000),
 primary key(owner,slot)
);
alter table public.workspaces enable row level security;
revoke all on public.workspaces from public,anon,authenticated;
grant select,delete,insert(slot,title,payload) on public.workspaces to authenticated;
create policy own_snapshots on public.workspaces to authenticated
 using(owner=(select auth.uid())) with check(owner=(select auth.uid()));

create view public.activity_daily with (security_invoker=true) as
 select (at_time at time zone 'UTC')::date as day, action, count(*) as hits
 from public.events where at_time >= now()-interval '30 days' group by 1,2;
revoke all on public.activity_daily from public,anon,authenticated;
grant select on public.activity_daily to authenticated;

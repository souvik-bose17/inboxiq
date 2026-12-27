-- Only the server-side service role can use the queue. No browser grants.
create schema iq_jobs;
revoke all on schema iq_jobs from public,authenticated,anon;
grant usage on schema iq_jobs to service_role;
create table iq_jobs.sources (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references auth.users on delete cascade,
 team uuid,
 provider text not null check(provider in ('brevo','hubspot')),
 mode text not null check(mode in ('private','public')),
 sealed text not null,
 report jsonb,
 updated timestamptz,
 attempted timestamptz,
 issue text check(issue in ('retry','reauthorize','limit')),
 lease uuid, until_at timestamptz,
 foreign key(team,owner) references public.iq_teams(id,owner) on delete cascade,
 unique nulls not distinct(owner,team,provider)
);
create index sources_team on iq_jobs.sources(team,owner);
create index sources_due on iq_jobs.sources(attempted);
alter table iq_jobs.sources enable row level security;
revoke all on iq_jobs.sources from public,anon,authenticated;
create policy server_only on iq_jobs.sources as restrictive using(false) with check(false);
grant select,insert,update,delete on iq_jobs.sources to service_role;
create function public.iq_job(op text,p jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare actor uuid; t uuid; a uuid; svc text; rowdata iq_jobs.sources; job uuid;
begin
 if op in ('list','connect','manual','disconnect') then
  a:=(p->>'actor')::uuid; t:=nullif(p->>'team','')::uuid; svc:=p->>'provider';
  if a is null then raise insufficient_privilege; end if;
  actor:=a;
  if t is not null then
    select owner into actor from public.iq_teams where id=t;
    if actor is null or (a<>actor and (op<>'list' or not exists(select from public.iq_members where member=a and team=t))) then raise insufficient_privilege;end if;
  end if;
  if op='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('provider',provider,'mode',mode,'report',report,'updated',updated,'attempted',attempted,'issue',issue,'running',coalesce(until_at>now(),false))) from iq_jobs.sources where owner=actor and team is not distinct from t),'[]'::jsonb);
  elsif op='connect' then
    insert into iq_jobs.sources(owner,team,provider,mode,sealed) values(actor,t,svc,p->>'mode',p->>'sealed') on conflict do nothing;
    return to_jsonb(found);
  elsif op='disconnect' then
    delete from iq_jobs.sources where owner=actor and team is not distinct from t and provider=svc;
    return to_jsonb(found);
  end if;
 end if;
 if op in ('manual','due') then
  select id into job from iq_jobs.sources where (until_at is null or until_at<now()) and
   (case when op='manual' then owner=actor and team is not distinct from t and provider=svc and (attempted is null or attempted<now()-interval '30 seconds')
    else issue is distinct from 'reauthorize' and (attempted is null or attempted<now()-interval '20 hours') end)
   order by attempted nulls first limit 1 for update skip locked;
  if job is null then return null;end if;
  update iq_jobs.sources set attempted=now(),lease=gen_random_uuid(),until_at=now()+interval '3 minutes' where id=job returning * into rowdata;
  return to_jsonb(rowdata)-'report';
 end if;
 if op='rotate' then
  update iq_jobs.sources set sealed=p->>'sealed' where id=(p->>'id')::uuid and lease=(p->>'lease')::uuid;
 elsif op='complete' then
  update iq_jobs.sources set report=coalesce(p->'report',report),updated=case when p?'report' then now() else updated end,issue=p->>'issue',lease=null,until_at=null where id=(p->>'id')::uuid and lease=(p->>'lease')::uuid;
 else raise exception 'unknown operation'; end if;
 return to_jsonb(found);
end $$;
revoke all on function public.iq_job(text,jsonb) from public,authenticated,anon;
grant execute on function public.iq_job(text,jsonb) to service_role;
grant select(id,owner) on public.iq_teams to service_role;
grant select(team,member) on public.iq_members to service_role;

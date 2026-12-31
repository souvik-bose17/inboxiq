-- Apply after support.sql and sync.sql. Provision operators separately by verified user ID.
create table iq_support.operators(user_id uuid primary key references auth.users on delete cascade);
alter table iq_support.requests add column working boolean not null default false,
 add column revision integer not null default 0;
create table iq_jobs.events(
 id bigint generated always as identity primary key,
 happened timestamptz not null default now(),
 principal uuid references auth.users on delete cascade,
 workspace uuid references public.iq_teams on delete cascade,
 provider text, event text not null, issue text
);
create index events_scope on iq_jobs.events(principal,workspace,id desc);
create index events_time on iq_jobs.events(happened);
alter table iq_support.operators enable row level security;
alter table iq_jobs.events enable row level security;
revoke all on iq_jobs.events,iq_support.operators from public,anon,authenticated;
grant select on iq_support.operators to service_role;
grant update(working,resolved_at,revision) on iq_support.requests to service_role;
grant select,insert,delete on iq_jobs.events to service_role;

create function iq_jobs.record_event() returns trigger language plpgsql security invoker set search_path='' as $$
declare s iq_jobs.sources; kind text;
begin
 if tg_op='DELETE' then
   if pg_trigger_depth()>1 then return null; end if;
   s:=old; kind:='Disconnected';
 else
   s:=new;
   if tg_op='INSERT' then kind:='Connected';
   elsif new.lease is not distinct from old.lease then return null;
   elsif new.lease is not null then kind:='Sync started';
   elsif new.issue is not null then kind:='Sync failed';
   else kind:='Report updated'; end if;
 end if;
 insert into iq_jobs.events(principal,workspace,provider,event,issue)
 values(s.owner,s.team,s.provider,kind,case when kind='Sync failed' then s.issue end);
 return null;
end $$;
revoke all on function iq_jobs.record_event() from public,anon,authenticated;
grant execute on function iq_jobs.record_event() to service_role;
create trigger log_sync after insert or update or delete on iq_jobs.sources for each row execute function iq_jobs.record_event();

create function public.iq_ops(op text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a uuid:=(p->>'actor')::uuid; t uuid:=nullif(p->>'team','')::uuid; principal_id uuid:=a;
 admin boolean:= t is null and exists(select from iq_support.operators where user_id=a);
begin
 if op in ('started','finished') then
   delete from iq_jobs.events where happened<now()-interval '90 days';
   insert into iq_jobs.events(event) values(op);
   return 'true';
 end if;
 if a is null then raise insufficient_privilege; end if;
 if op='monitor' then
   if t is not null then
     select owner into principal_id from public.iq_teams where id=t;
     if principal_id is null or (principal_id<>a and not exists(select from public.iq_members where member=a and team=t)) then raise insufficient_privilege;end if;
   end if;
   return jsonb_build_object('operator',admin,
    'heartbeat',(select jsonb_build_object('event',event,'time',happened) from iq_jobs.events where principal is null order by id desc limit 1),
    'sources',coalesce((select jsonb_agg(jsonb_build_object('provider',provider,'mode',mode,'updated',updated,'attempted',attempted,'issue',issue,'until',until_at)) from iq_jobs.sources where owner=principal_id and team is not distinct from t),'[]'),
    'events',coalesce((select jsonb_agg(e order by id desc) from (select id,happened,event,provider,issue from iq_jobs.events where principal=principal_id and workspace is not distinct from t order by id desc limit 200) e),'[]'));
 end if;
 if not admin then return null; end if;
 if op='tickets' then
   return coalesce((select jsonb_agg(q order by created_at desc,id) from
     (select id,created_at,topic,working,resolved_at,revision from iq_support.requests order by created_at desc,id limit 51 offset greatest(0,(p->>'page')::int)*50) q),'[]');
 elsif op='ticket' then
   return (select jsonb_build_object('reply',reply_to,'message',message) from iq_support.requests where id=(p->>'id')::uuid);
 elsif op='updateTicket' and p->>'status' in ('Open','In progress','Resolved') then
   update iq_support.requests set working=(p->>'status'='In progress'),resolved_at=case when p->>'status'='Resolved' then now() end,revision=revision+1
    where id=(p->>'id')::uuid and revision=(p->>'revision')::integer;
   return to_jsonb(found);
 end if;
 return null;
end $$;
revoke all on function public.iq_ops(text,jsonb) from public,anon,authenticated;
grant execute on function public.iq_ops(text,jsonb) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net;;
create table iq_jobs.watch(source uuid primary key references iq_jobs.sources on delete cascade);
create table iq_jobs.daily(source uuid references iq_jobs.watch on delete cascade,day date,metrics jsonb not null,primary key(source,day));
create table iq_jobs.notes(source uuid references iq_jobs.sources on delete cascade,item text check(length(item)<=90),revision int not null,body jsonb not null check(octet_length(body::text)<=32000),primary key(source,item));
create table iq_jobs.pulses(ticket uuid primary key,issued timestamptz default now());
alter table iq_jobs.watch enable row level security;
alter table iq_jobs.daily enable row level security;
alter table iq_jobs.notes enable row level security;
alter table iq_jobs.pulses enable row level security;
revoke all on iq_jobs.watch,iq_jobs.daily,iq_jobs.notes,iq_jobs.pulses from public,anon,authenticated;
grant select,insert,update,delete on iq_jobs.watch,iq_jobs.daily,iq_jobs.notes,iq_jobs.pulses to service_role;;
create function public.iq_preferences(op text,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s iq_jobs.sources; a uuid:=auth.uid(); k text:=p->>'item'; rev int;
begin
 if a is null then raise insufficient_privilege;end if;
 if op='history' then
 return coalesce((select jsonb_agg(jsonb_build_object('provider',x.provider,'source',x.id,'enabled',w.source is not null,'days',coalesce((select jsonb_agg(jsonb_build_object('day',day,'metrics',metrics) order by day desc) from iq_jobs.daily where source=x.id),'[]'::jsonb)))
 from iq_jobs.sources x left join iq_jobs.watch w on x.id=w.source where x.owner=a and x.team is null),'[]'::jsonb);
 end if;
 select * into s from iq_jobs.sources where id=(p->>'source')::uuid and owner=a and team is null for update;
 if not found then return null;end if;
 if op='enable' then
 insert into iq_jobs.watch values(s.id) on conflict do nothing;return 'true';
 elsif op='disable' then delete from iq_jobs.watch where source=s.id;return 'true';
 elsif op='read' then return coalesce((select jsonb_build_object('revision',revision,'body',body) from iq_jobs.notes where source=s.id and item=k),'{"revision":0}'::jsonb);
 elsif op='save' then
 if (p->>'revision')::int=0 then
 if (select count(*) from iq_jobs.notes where source=s.id)>=250 then raise exception 'limit';end if;
 insert into iq_jobs.notes values(s.id,k,1,p->'body') on conflict do nothing returning revision into rev;
 else
 update iq_jobs.notes set revision=revision+1,body=p->'body' where source=s.id and item=k and revision=(p->>'revision')::int returning revision into rev;
 end if;
 return jsonb_build_object('revision',rev);
 end if;
 raise exception 'invalid operation';
end $$;
revoke all on function public.iq_preferences(text,jsonb) from public,anon;
grant execute on function public.iq_preferences(text,jsonb) to authenticated;;
create function iq_jobs.daily_capture() returns trigger language plpgsql security invoker set search_path='' as $$
declare m jsonb;
begin
 if new.report is null or not exists(select from iq_jobs.watch where source=new.id) then return null;end if;
 if new.provider='brevo' then
 select jsonb_build_object('campaigns',count(*),'delivered',sum(d) filter(where d>0 and c between 0 and d),'clicks',sum(c) filter(where d>0 and c between 0 and d),'complaints',case when count(spam)=count(*) then sum(spam) end)
 into m from (select (v->>'delivered')::bigint d,(v->>'uniqueClicks')::bigint c,(v->>'complaints')::bigint spam from jsonb_array_elements(new.report->'campaigns') v) q;
 else m:=jsonb_build_object('contacts',new.report->'all','leads',new.report->'lead','customers',new.report->'customer');end if;
 insert into iq_jobs.daily values(new.id,(new.updated at time zone 'UTC')::date,m)
 on conflict(source,day) do update set metrics=excluded.metrics;
 return null;end $$;
revoke all on function iq_jobs.daily_capture() from public,anon,authenticated;
grant execute on function iq_jobs.daily_capture() to service_role;
create trigger daily_capture after update of updated on iq_jobs.sources for each row when(new.team is null and new.updated is distinct from old.updated and new.updated is not null) execute function iq_jobs.daily_capture();;
create function public.iq_pulse(op text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare s iq_jobs.sources;
begin
 if op='redeem' then
 delete from iq_jobs.pulses where ticket=(p->>'ticket')::uuid and issued>now()-interval '2 minutes';return to_jsonb(found);
 elsif op='claim' then
 select x.* into s from iq_jobs.sources x join iq_jobs.watch w on w.source=x.id where x.team is null and x.issue is distinct from 'reauthorize' and (x.until_at is null or x.until_at<now()) and (x.attempted is null or x.attempted<=now()-interval '59 minutes')
 order by x.attempted nulls first limit 1 for update of x skip locked;
 if not found then return null;end if;
 update iq_jobs.sources set attempted=now(),lease=gen_random_uuid(),until_at=now()+interval '3 minutes' where id=s.id returning * into s;
 return to_jsonb(s)-'report';
 end if;raise exception 'invalid';end $$;
revoke all on function public.iq_pulse(text,jsonb) from public,anon,authenticated;
grant execute on function public.iq_pulse(text,jsonb) to service_role;;
create function iq_jobs.dispatch() returns void language plpgsql security invoker set search_path='' as $$
declare t uuid:=gen_random_uuid();
begin
 if exists(select from iq_jobs.watch w join iq_jobs.sources s on w.source=s.id where s.issue is distinct from 'reauthorize' and (attempted is null or attempted<=now()-interval '59 minutes') and (until_at is null or until_at<now())) then
 insert into iq_jobs.pulses(ticket) values(t);
 perform net.http_post(url:='https://inboxiq-v2.vercel.app/api/sync',body:=jsonb_build_object('action','pulse','ticket',t),timeout_milliseconds:=95000);
 end if;
end $$;
revoke all on function iq_jobs.dispatch() from public,anon,authenticated;
select cron.schedule('iq-hourly-watch','7,22,37,52 * * * *','select iq_jobs.dispatch()');
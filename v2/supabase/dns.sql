create table iq_jobs.dns_watch(
 id uuid primary key default gen_random_uuid(),
 principal uuid not null references auth.users on delete cascade,
 workspace uuid references public.iq_teams on delete cascade,
 host text not null check(length(host) between 3 and 253),
 selector text not null check(length(selector)<=63),
 active boolean not null default true,
 lease uuid, until_at timestamptz, attempted timestamptz,
 baseline jsonb, samples jsonb not null default '[]',
 unique nulls not distinct(principal,workspace,host,selector)
);
create index dns_workspace on iq_jobs.dns_watch(workspace);
alter table iq_jobs.dns_watch enable row level security;
revoke all on iq_jobs.dns_watch from public,anon,authenticated;
grant select,insert,update on iq_jobs.dns_watch to service_role;
create function public.iq_dns(op text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a uuid:=(p->>'actor')::uuid; t uuid:=nullif(p->>'team','')::uuid; who uuid:=a;
 w iq_jobs.dns_watch; changes jsonb; sample jsonb;
begin
 if op='due' then
 with jobs as (
 update iq_jobs.dns_watch set lease=gen_random_uuid(),until_at=now()+interval '3 minutes',attempted=now()
 where active and (until_at is null or until_at<now()) and (samples->0->>'at' is null or (samples->0->>'at')::timestamptz < date_trunc('day',now(),'UTC'))
 returning id,host,selector,lease)
 select coalesce(jsonb_agg(jobs),'[]') into sample from jobs;return sample;
 end if;
 if op='finish' then
 select * into w from iq_jobs.dns_watch where id=(p->>'id')::uuid and active and lease=(p->>'lease')::uuid for update;
 if not found then return 'false';end if;
 select coalesce(jsonb_agg(k order by k),'[]') into changes from jsonb_object_keys(p->'marks') k
 where w.baseline ? k and w.baseline->k is distinct from p->'marks'->k;
 sample=jsonb_build_object('at',now(),'score',p->'score','state',p->>'state','changes',changes,'checks',p->'checks');
 update iq_jobs.dns_watch set lease=null,until_at=null,
 baseline=coalesce(w.baseline,'{}')||coalesce(p->'marks','{}'),
 samples=jsonb_build_array(sample)||(w.samples-29) where id=w.id;
 return 'true';
 end if;
 if a is null then raise insufficient_privilege; end if;
 if t is not null then
 select owner into who from public.iq_teams where id=t;
 if who is null or (a<>who and (op<>'list' or not exists(select from public.iq_members where member=a and team=t))) then raise insufficient_privilege;end if;
 end if;
 if op in ('add','resume','pause','check') then
 perform pg_advisory_xact_lock(hashtextextended('iq_dns_capacity',0));
 if op='add' then
 if (select count(*) from iq_jobs.dns_watch where active)>=12 then return '"capacity"';end if;
 if (select count(*) from iq_jobs.dns_watch where principal=who and workspace is not distinct from t)>=3 then return '"limit"';end if;
 insert into iq_jobs.dns_watch(principal,workspace,host,selector,active) values(who,t,p->>'host',p->>'selector',false) on conflict do nothing returning * into w;
 if not found then return '"duplicate"';end if;
 else
 select * into w from iq_jobs.dns_watch where id=(p->>'id')::uuid and principal=who and workspace is not distinct from t for update;
 if not found then raise insufficient_privilege;end if;
 end if;
 if op='pause' then update iq_jobs.dns_watch set active=false,lease=null,until_at=null where id=w.id;return 'true';end if;
 if op='check' and not w.active then raise insufficient_privilege;end if;
 if not w.active and (select count(*) from iq_jobs.dns_watch where active)>=12 then
 return '"capacity"';end if;
 update iq_jobs.dns_watch set active=true where id=w.id;
 if w.until_at>now() or w.attempted>now()-interval '5 minutes' then return '"recent"';end if;
 update iq_jobs.dns_watch set attempted=now(),lease=gen_random_uuid(),until_at=now()+interval '3 minutes' where id=w.id returning * into w;
 return jsonb_build_object('id',w.id,'host',w.host,'selector',w.selector,'lease',w.lease);
 end if;
 if op<>'list' then raise insufficient_privilege;end if;
 return (select coalesce(jsonb_agg(q order by host),'[]') from (select id,host,selector,active,samples,until_at>now() as busy from iq_jobs.dns_watch where principal=who and workspace is not distinct from t) q);
end $$;
revoke all on function public.iq_dns(text,jsonb) from public,authenticated,anon;
grant execute on function public.iq_dns(text,jsonb) to service_role;

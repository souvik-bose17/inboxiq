create table iq_jobs.hl_accounts(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 sealed text not null, generation uuid not null default gen_random_uuid(),
 attempted timestamptz, failed boolean not null default false
);
create table iq_jobs.hl_days(
 owner_id uuid references iq_jobs.hl_accounts on delete cascade,
 day date not null, report jsonb not null, primary key(owner_id,day)
);
alter table iq_jobs.hl_accounts enable row level security;
alter table iq_jobs.hl_days enable row level security;
revoke all on iq_jobs.hl_accounts,iq_jobs.hl_days from public,anon,authenticated;
create function public.iq_highlevel(op text,p jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=(p->>'uid')::uuid; d date:=(now() at time zone 'utc')::date; a iq_jobs.hl_accounts; result jsonb;
begin
 if op='due' then
 delete from iq_jobs.hl_days where day<=d-30;
 with batch as (select owner_id from iq_jobs.hl_accounts where attempted is null or (attempted at time zone 'utc')::date<d order by attempted nulls first limit 5 for update skip locked),
 jobs as (update iq_jobs.hl_accounts x set attempted=now(),failed=true from batch where batch.owner_id=x.owner_id returning x.owner_id,x.generation,x.sealed)
 select coalesce(jsonb_agg(to_jsonb(jobs)),'[]'::jsonb) into result from jobs;
 return result;
 end if;
 if u is null then raise exception 'owner required';end if;
 if op='disconnect' then delete from iq_jobs.hl_accounts where owner_id=u;return 'true';end if;
 if op='enable' then
 insert into iq_jobs.hl_accounts(owner_id,sealed) values(u,p->>'sealed');
 end if;
 select * into a from iq_jobs.hl_accounts where owner_id=u for update;
 if not found then return 'null';end if;
 if op='fail' then update iq_jobs.hl_accounts set failed=true where owner_id=u and generation=(p->>'generation')::uuid;return 'true';end if;
 if op in ('enable','save') then
 if op='save' and a.generation is distinct from (p->>'generation')::uuid then return 'null';end if;
 insert into iq_jobs.hl_days values(u,d,p->'report') on conflict(owner_id,day) do update set report=excluded.report;
 update iq_jobs.hl_accounts set failed=false where owner_id=u;
 a.failed:=false;
 end if;
 if op not in ('enable','save','get') then raise exception 'bad op';end if;
 return to_jsonb(a)||jsonb_build_object('history',(select jsonb_agg(report order by day desc) from iq_jobs.hl_days where owner_id=u and day>d-30));
end $$;
revoke all on function public.iq_highlevel(text,jsonb) from public,anon,authenticated;
grant execute on function public.iq_highlevel(text,jsonb) to service_role;

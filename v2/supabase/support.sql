create schema iq_support;
revoke all on schema iq_support from public,anon,authenticated;
grant usage on schema iq_support to service_role;
create table iq_support.requests(
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 topic text not null check(topic in ('Support','Privacy','Deletion','Security')),
 reply_to text not null check(length(reply_to) between 3 and 254),
 message text not null check(length(message) between 10 and 2000),
 bucket text not null check(length(bucket)=64),
 resolved_at timestamptz
);
alter table iq_support.requests enable row level security;
revoke all on iq_support.requests from public,anon,authenticated;
grant select,insert on iq_support.requests to service_role;
create policy server_only on iq_support.requests as restrictive using(false) with check(false);
create index support_rate on iq_support.requests(bucket,created_at);
create function public.iq_support_create(category text,reply text,body_text text,rate_key text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare receipt uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(rate_key,0));
 if (select count(*) from iq_support.requests where bucket=rate_key and created_at>now()-interval '1 hour')>=5 then return null; end if;
 insert into iq_support.requests(topic,reply_to,message,bucket) values(category,reply,body_text,rate_key) returning id into receipt;
 return receipt;
end $$;
revoke all on function public.iq_support_create(text,text,text,text) from public,anon,authenticated;
grant execute on function public.iq_support_create(text,text,text,text) to service_role;

create table iq_jobs.reviews(
 principal uuid not null references auth.users on delete cascade,
 workspace uuid references public.iq_teams on delete cascade,
 id uuid primary key default gen_random_uuid(),due timestamptz not null,
 subject text not null, ready timestamptz, reviewed timestamptz
);
create index review_pending on iq_jobs.reviews(due) where ready is null;
create table iq_jobs.permissions(
 principal uuid not null references auth.users on delete cascade,
 workspace uuid references public.iq_teams on delete cascade,
 profile text not null check(profile ~ '^[A-Za-z0-9_-]{1,50}$'),
 decision text not null check(decision in ('confirmed','suppressed','withdrawn')),
 evidence text not null check(length(trim(evidence)) between 1 and 120),
 recorded timestamptz not null default clock_timestamp(),id bigint generated always as identity primary key
);
create index decisions on iq_jobs.permissions(principal,workspace,profile,id desc);
alter table iq_jobs.permissions enable row level security;
alter table iq_jobs.reviews enable row level security;
revoke all on iq_jobs.permissions,iq_jobs.reviews from public,anon,authenticated;
grant select,insert on iq_jobs.permissions to service_role;
grant select,insert,update,delete on iq_jobs.reviews to service_role;
create function public.iq_review(op text,p jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare a uuid:=(p->>'actor')::uuid; t uuid:=nullif(p->>'team','')::uuid; who uuid:=a; ct int;
begin
 if op='tick' then
 update iq_jobs.reviews set ready=now() where ready is null and due<=now();
 get diagnostics ct=row_count;return to_jsonb(ct);
 end if;
 if a is null then raise insufficient_privilege;end if;
 if t is not null then
 select owner into who from public.iq_teams where id=t;
 if who is null or (a<>who and (op<>'desk' or not exists(select from public.iq_members where member=a and team=t))) then raise insufficient_privilege;end if;
 end if;
 if op='publish' then
 perform pg_advisory_xact_lock(hashtextextended(who::text||coalesce(t::text,''),0));
 if jsonb_array_length(p->'steps') not between 0 and 12 then raise exception 'invalid';end if;
 delete from iq_jobs.reviews where principal=who and workspace is not distinct from t;
 insert into iq_jobs.reviews(principal,workspace,due,subject) select who,t,(x->>'due')::timestamptz,left(x->>'subject',240) from jsonb_array_elements(p->'steps') x;
 elsif op='reviewed' then
 update iq_jobs.reviews set reviewed=now() where principal=who and workspace is not distinct from t and id=(p->>'id')::uuid and ready is not null and reviewed is null;
 elsif op='decision' then
 insert into iq_jobs.permissions(principal,workspace,profile,decision,evidence) values(who,t,p->>'profile',p->>'decision',p->>'evidence');
 elsif op<>'desk' then raise insufficient_privilege;
 end if;
 return jsonb_build_object('reviews',coalesce((select jsonb_agg(q order by due) from (select id,due,subject,ready,reviewed from iq_jobs.reviews where principal=who and workspace is not distinct from t) q),'[]'),
 'permissions',coalesce((select jsonb_agg(q) from (select distinct on(profile) profile,decision,recorded,case when a=who then evidence end evidence from iq_jobs.permissions where principal=who and workspace is not distinct from t order by profile,id desc) q),'[]'));
end $$;
revoke all on function public.iq_review(text,jsonb) from public,authenticated,anon;
grant execute on function public.iq_review(text,jsonb) to service_role;

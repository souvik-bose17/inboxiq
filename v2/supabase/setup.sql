-- InboxIQ V2. Apply once to a fresh Supabase project.
create schema inboxiq_private;
revoke all on schema inboxiq_private from public, anon;
grant usage on schema inboxiq_private to authenticated;
create table inboxiq_private.generations (
 owner uuid not null references auth.users(id) on delete cascade,
 at_time timestamptz not null default now(),
 id bigint generated always as identity primary key
);
alter table inboxiq_private.generations enable row level security;
revoke all on inboxiq_private.generations from public, anon, authenticated;
create index generations_owner_time on inboxiq_private.generations(owner,at_time);
create index generations_time on inboxiq_private.generations(at_time);
create function inboxiq_private.reserve_generation() returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null then return false; end if;
 perform pg_advisory_xact_lock(714208);
 delete from inboxiq_private.generations where at_time <= now()-interval '24 hours';
 if (select count(*) from inboxiq_private.generations)>=100 or
 (select count(*) from inboxiq_private.generations where owner=actor)>=10 then return false; end if;
 insert into inboxiq_private.generations(owner) values(actor);
 return true;
end $$;
revoke all on function inboxiq_private.reserve_generation() from public,anon;
grant execute on function inboxiq_private.reserve_generation() to authenticated;
create function public.reserve_generation() returns boolean
language sql security invoker set search_path='' as $$
 select inboxiq_private.reserve_generation()
$$;
revoke all on function public.reserve_generation() from public,anon;
grant execute on function public.reserve_generation() to authenticated;
create table public.events (
 id bigint generated always as identity primary key,
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 action text not null check(action in ('Campaigns','Studio','Delivery','Audience','Growth','Generated','Copied')),
 at_time timestamptz not null default now()
);
create index events_owner_time on public.events(owner,at_time);
alter table public.events enable row level security;
revoke all on public.events from public,anon,authenticated;
grant select, delete, insert(action) on public.events to authenticated;
create policy read_self on public.events for select to authenticated using(owner=(select auth.uid()));
create policy insert_self on public.events for insert to authenticated with check(owner=(select auth.uid()));
create policy delete_self on public.events for delete to authenticated using(owner=(select auth.uid()));

-- Keep automatic RLS enabled while disallowing direct API execution.
do $$
begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
   revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
 end if;
end $$;
create policy no_direct_quota_access on inboxiq_private.generations
 as restrictive for all to public using (false) with check (false);

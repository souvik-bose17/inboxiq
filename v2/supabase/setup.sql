create table public.generations (owner uuid references auth.users on delete cascade, at_time timestamptz default now());
alter table public.generations enable row level security;
revoke all on public.generations from anon, authenticated;
create index on public.generations(owner,at_time);
create function public.reserve_generation() returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 perform pg_advisory_xact_lock(714208);
 if (select count(*) from public.generations where at_time>now()-interval '24 hours')>=100 or
 (select count(*) from public.generations where owner=auth.uid() and at_time>now()-interval '24 hours')>=10 then return false; end if;
 insert into public.generations(owner) values(auth.uid());
 return true;
end $$;
revoke all on function public.reserve_generation() from public,anon;
grant execute on function public.reserve_generation() to authenticated;
create table public.events(owner uuid default auth.uid() references auth.users on delete cascade, action text check(action in ('Campaigns','Studio','Delivery','Audience','Growth','Generated','Copied')), at_time timestamptz default now());
alter table public.events enable row level security;
create policy own on public.events for all to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
grant select,insert,delete on public.events to authenticated;

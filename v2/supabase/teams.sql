-- Independent of existing personal versions. Ten workspaces per owner, ten versions each.
create table public.iq_teams (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 60),
 slot smallint not null check(slot between 1 and 10),
 unique(owner,slot), unique(id,owner)
);
create table public.iq_members (
 team uuid not null,
 owner uuid not null default auth.uid(),
 member uuid not null references auth.users(id) on delete cascade,
 privilege text not null check(privilege in ('editor','viewer')),
 primary key(team,member), check(owner<>member),
 foreign key(team,owner) references public.iq_teams(id,owner) on delete cascade
);
create index iq_members_user on public.iq_members(member,team);
create index iq_members_owner on public.iq_members(owner,team);
create table public.iq_versions (
 team uuid not null references public.iq_teams(id) on delete cascade,
 slot smallint not null check(slot between 1 and 10),
 title text not null check(length(trim(title)) between 1 and 80),
 saved_at timestamptz not null default clock_timestamp(),
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload @> '{"version":1}' and octet_length(payload::text)<=3000000),
 primary key(team,slot)
);
alter table public.iq_teams enable row level security;
alter table public.iq_members enable row level security;
alter table public.iq_versions enable row level security;
revoke all on public.iq_teams, public.iq_members, public.iq_versions from public,anon,authenticated;
grant select,insert(title,slot),update(title),delete on public.iq_teams to authenticated;
grant select,insert(team,member,privilege),update(privilege),delete on public.iq_members to authenticated;
grant select,insert(team,title,slot,payload),delete on public.iq_versions to authenticated;
create policy team_read on public.iq_teams for select to authenticated using(owner=(select auth.uid()) or id in (select team from public.iq_members where member=(select auth.uid())));
create policy team_add on public.iq_teams for insert to authenticated with check(owner=(select auth.uid()));
create policy team_edit on public.iq_teams for update to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create policy team_remove on public.iq_teams for delete to authenticated using(owner=(select auth.uid()));
create policy member_read on public.iq_members for select to authenticated using(owner=(select auth.uid()) or member=(select auth.uid()));
-- Composite FK ensures the caller must actually own this team.
create policy member_add on public.iq_members for insert to authenticated with check(owner=(select auth.uid()));
create policy member_edit on public.iq_members for update to authenticated using(owner=(select auth.uid())) with check(owner=(select auth.uid()));
create policy member_remove on public.iq_members for delete to authenticated using(owner=(select auth.uid()) or member=(select auth.uid()));
create policy version_read on public.iq_versions for select to authenticated using(team in (select id from public.iq_teams));
create policy version_add on public.iq_versions for insert to authenticated with check(
 team in (select id from public.iq_teams where owner=(select auth.uid()))
 or team in (select team from public.iq_members where member=(select auth.uid()) and privilege='editor'));
create policy version_remove on public.iq_versions for delete to authenticated using(team in (select id from public.iq_teams where owner=(select auth.uid())));

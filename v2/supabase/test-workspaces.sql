begin;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role authenticated;
 insert into public.events(action) values ('Growth'),('Growth');
 insert into public.workspaces(slot,title,payload) values (1,'QA','{"version":1,"draft":"fiction"}');
 if (select count(*) from public.workspaces where payload->>'draft'='fiction')<>1 or (select sum(hits) from public.activity_daily) is distinct from 2 then raise exception 'read failed'; end if;
 begin
 update public.workspaces set title='modified';
 raise exception 'mutable';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if exists(select from public.workspaces) or exists(select from public.activity_daily) then raise exception 'read leak';end if;
 delete from public.workspaces;
 if found then raise exception 'delete leak';end if;
 begin
 insert into public.workspaces(owner,slot,title,payload) values(a,2,'test','{"version":1}');
 raise exception 'spoof'; exception when insufficient_privilege then null;end;
 insert into public.workspaces(slot,title,payload) values(1,'QA','{"version":1}');
 delete from public.workspaces;
 if not found then raise exception 'cannot remove';end if;
 reset role;
 set local role anon;
 begin perform * from public.workspaces; raise exception 'anon read';exception when insufficient_privilege then null;end;
 reset role;
end $$;
select 'workspace isolation passed' as result;
rollback;

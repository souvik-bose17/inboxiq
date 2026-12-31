begin;
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); i int;
begin
 insert into auth.users(id) values(a),(b);
 perform set_config('request.jwt.claim.sub',a::text,true);
 set local role authenticated;
 insert into public.events(action) values ('Studio');
 if (select count(*) from public.events) <> 1 then raise exception 'missing own event'; end if;
 for i in 1..10 loop if public.reserve_generation() is not true then raise exception 'quota too low'; end if; end loop;
 if public.reserve_generation() is not false then raise exception 'quota exceeded'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 if exists(select 1 from public.events) then raise exception 'read leak'; end if;
 delete from public.events;
 if found then raise exception 'delete leak'; end if;
 if public.reserve_generation() is not true then raise exception 'separate quota'; end if;
 begin
 insert into public.events(owner,action) values(a,'Growth');
 raise exception 'spoofed insert';
 exception when insufficient_privilege then null;end;
 reset role;
 set local role anon;
 begin
 perform * from public.events;
 raise exception 'anonymous read'; exception when insufficient_privilege then null; end;
 begin
 perform public.reserve_generation();
 raise exception 'anonymous quota'; exception when insufficient_privilege then null; end;
 reset role;
end $test$;
select 'all assertions passed' as result;
rollback;

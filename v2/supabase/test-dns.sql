-- Run only in rollback transaction immediately after creating the empty schema.
begin;
lock table iq_jobs.dns_watch in share row exclusive mode;
do $$
declare a jsonb:=jsonb_build_object('actor',(select id from auth.users limit 1),'host','demo.example','selector','pilot'); j jsonb; b jsonb;
begin
 assert not exists(select from iq_jobs.dns_watch);
 j=public.iq_dns('add',a);
 assert jsonb_array_length(public.iq_dns('list',jsonb_build_object('actor',gen_random_uuid())))=0;
 assert public.iq_dns('due','{}')='[]';
 assert public.iq_dns('finish',j||'{"marks":{"SPF":"old"},"score":100}')='true';
 assert public.iq_dns('finish',j)='false';
 assert public.iq_dns('due','{}')='[]';
 for i in 1..31 loop
 update iq_jobs.dns_watch set attempted=null where id=(j->>'id')::uuid;
 j=public.iq_dns('check',a||jsonb_build_object('id',j->'id'));
 assert public.iq_dns('finish',j||'{"marks":{},"state":"DNS unavailable"}')='true';
 end loop;
 update iq_jobs.dns_watch set attempted=null where id=(j->>'id')::uuid;
 j=public.iq_dns('check',a||jsonb_build_object('id',j->'id'));
 assert public.iq_dns('finish',j||'{"marks":{"SPF":"new"}}')='true';
 b=public.iq_dns('list',a);
 assert jsonb_array_length(b->0->'samples')=30;
 assert b->0->'samples'->0->'changes'='["SPF"]';
 assert public.iq_dns('pause',a||jsonb_build_object('id',j->'id'))='true';
end $$;
select 'passed' as result; rollback;

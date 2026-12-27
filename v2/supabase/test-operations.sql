-- Run inside a transaction and roll back. Synthetic records only.
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); ctx jsonb; r uuid; job jsonb;
begin
 insert into auth.users(id) values(a),(b);
 insert into iq_support.operators values(a);
 set local role service_role;
 ctx:=jsonb_build_object('actor',a,'provider','brevo','mode','private','sealed','fixture');
 perform public.iq_job('connect',ctx);
 job:=public.iq_job('manual',ctx);
 perform public.iq_job('complete',job||'{"issue":"retry"}');
 assert jsonb_array_length(public.iq_ops('monitor',ctx)->'events')=3;
 assert public.iq_ops('monitor',ctx)->'events'->0->>'event'='Sync failed';
 assert jsonb_array_length(public.iq_ops('monitor',jsonb_build_object('actor',b))->'events')=0;
 perform public.iq_job('disconnect',ctx);
 r:=public.iq_support_create('Support','test@example.invalid','fictional ticket',repeat('0',64));
 ctx:=ctx||jsonb_build_object('id',r,'revision',0,'status','Resolved');
 assert public.iq_ops('ticket',jsonb_build_object('actor',b,'id',r)) is null;
 assert public.iq_ops('tickets',jsonb_build_object('actor',b)) is null;
 assert public.iq_ops('ticket',ctx)->>'message'='fictional ticket';
 assert public.iq_ops('updateTicket',ctx)='true';
 assert public.iq_ops('updateTicket',ctx)='false';
 assert not has_function_privilege('authenticated','public.iq_ops(text,jsonb)','execute');
 reset role;
end $$;

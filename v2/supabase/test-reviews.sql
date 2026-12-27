do $$
declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid(); ctx jsonb;
begin
 insert into auth.users(id) values(a),(b);
 set local role service_role;
 ctx:=jsonb_build_object('actor',a,'steps',jsonb_build_array(jsonb_build_object('due',now(),'subject','Fixture')));
 perform public.iq_review('publish',ctx);
 perform public.iq_review('tick','{}');
 assert public.iq_review('tick','{}')='0';
 assert public.iq_review('desk',ctx)->'reviews'->0->>'ready' is not null;
 perform public.iq_review('decision',ctx||'{"profile":"A","decision":"suppressed","evidence":"test"}');
 assert public.iq_review('desk',jsonb_build_object('actor',b))='{"reviews":[],"permissions":[]}'::jsonb;
 assert not has_function_privilege('authenticated','public.iq_review(text,jsonb)','execute');
 reset role;
end $$;

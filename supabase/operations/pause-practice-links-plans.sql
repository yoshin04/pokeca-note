-- Keep existing participants, original studies and reference shares.
begin;
revoke execute on function public.create_practice_join_link(uuid,integer),public.list_practice_join_links(uuid),public.revoke_practice_join_link(uuid),public.practice_join_link_info(text),public.join_practice_link(text),public.save_practice_plan(uuid,uuid,uuid,text,integer) from authenticated;
commit;
-- Resume after verification:
-- grant execute on function public.create_practice_join_link(uuid,integer),public.list_practice_join_links(uuid),public.revoke_practice_join_link(uuid),public.practice_join_link_info(text),public.join_practice_link(text),public.save_practice_plan(uuid,uuid,uuid,text,integer) to authenticated;

-- Run only against the audited existing project after rolling the UI back.
-- Preserve all content, comments, versions and personal status records.
begin;
revoke execute on function public.set_study_review(uuid,uuid,integer,boolean),public.post_versioned_study_review(uuid,uuid,jsonb,text,uuid,integer),public.post_versioned_study_reply(uuid,text,uuid,integer) from authenticated;
revoke insert,update,delete on public.study_review_states from authenticated;
commit;
-- To resume after validation, grant execute on the same three functions to
-- authenticated, and grant insert,update,delete on public.study_review_states
-- to authenticated. Existing RLS policies remain mandatory.

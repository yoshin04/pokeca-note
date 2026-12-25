-- Optional incident pause: keep all data and explicit-only LGTM semantics.
begin;
alter table public.comments disable trigger study_comment_notification;
revoke execute on function public.set_study_notification_read(uuid,boolean) from authenticated;
commit;
-- Resume after verification:
-- alter table public.comments enable trigger study_comment_notification;
-- grant execute on function public.set_study_notification_read(uuid,boolean) to authenticated;

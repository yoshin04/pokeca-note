-- Emergency fail-closed rollback. Audit the explicit target first. Preserve data.
begin;
set local lock_timeout='5s';
create or replace function public.share_study_reference(source uuid,target uuid,expected_revision integer) returns uuid language plpgsql security definer set search_path=public as $$
begin raise exception '参照共有は一時停止中です'; end$$;
create or replace function public.has_study_grant(d uuid,p uuid default null) returns boolean language sql stable security definer set search_path=public as $$select false$$;
notify pgrst,'reload schema';
commit;

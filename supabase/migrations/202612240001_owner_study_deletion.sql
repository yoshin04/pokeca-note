-- Owner-only deletion also supports legacy independent snapshots. No stored content is rewritten.
create or replace function public.delete_study(target uuid,expected_revision integer,expected_practices uuid[]) returns void language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if not is_active_member() then raise exception 'forbidden'; end if;
 if owns_study_deletion(target) then return; end if;
 select * into d from documents where id=target and owner=auth.uid() and published for update;
 if not found then raise exception 'forbidden'; end if;
 if d.revision is distinct from expected_revision then raise exception '資料が更新されています。再読込してください'; end if;
 if (select coalesce(array_agg(practice_id order by practice_id),'{}'::uuid[]) from practice_studies where document_id=target) is distinct from (select coalesce(array_agg(v order by v),'{}'::uuid[]) from unnest(expected_practices) v) then raise exception '共有先が変更されています。再読込して削除の影響を確認してください'; end if;
 insert into study_deletions(id,owner) values(target,auth.uid());
 delete from documents where id=target;
end$$;
-- Permanent ID tombstones prevent another device/tab from recreating a deleted
-- document after the temporary Storage cleanup receipt has been cleared.
create table public.deleted_study_ids(id uuid primary key);
alter table public.deleted_study_ids enable row level security;
revoke all on public.deleted_study_ids from public,anon,authenticated;
insert into public.deleted_study_ids select id from public.study_deletions;
create function public.remember_deleted_study() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into deleted_study_ids(id) values(old.id) on conflict do nothing;
 return old;
end$$;
revoke all on function public.remember_deleted_study() from public,anon,authenticated;
create trigger remember_deleted_study after delete on public.documents for each row execute function public.remember_deleted_study();
create or replace function public.guard_deleted_study_id() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from study_deletions where id=new.id) or exists(select 1 from deleted_study_ids where id=new.id) then raise exception '削除済みの資料IDです'; end if;
 return new;
end$$;

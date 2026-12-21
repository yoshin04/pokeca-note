-- No historic document, snapshot, review or image is rewritten or inferred.
create table public.practice_studies (
 id uuid primary key default gen_random_uuid(),
 practice_id uuid not null references public.practices(id) on delete cascade,
 document_id uuid not null references public.documents(id) on delete cascade,
 shared_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 unique(practice_id,document_id)
);
create index practice_studies_document on public.practice_studies(document_id);
alter table public.practice_studies enable row level security;
revoke all on public.practice_studies from public,anon,authenticated;
grant select on public.practice_studies to authenticated;
create policy reference_read on public.practice_studies for select to authenticated using(
 public.is_active_member() and (public.attends(practice_id) or exists(select 1 from public.documents d where d.id=document_id and d.owner=auth.uid()))
);

-- Keep ordinary private/core/legacy visibility separate from explicit grants.
create function public.can_read_study_base(d uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from documents where id=d and
 ((not published and owner=auth.uid()) or (published and ((owner=auth.uid() and scope<>'practice') or
 (scope='core' and member_role() in ('core','admin')) or (scope='practice' and attends(practice_id))))))
$$;
create function public.has_study_grant(d uuid,p uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from practice_studies r join documents s on s.id=r.document_id
 where r.document_id=d and (p is null or r.practice_id=p) and s.published and not s.snapshot and attends(r.practice_id))
$$;
create or replace function public.can_read(d uuid) returns boolean language sql stable security definer set search_path=public as $$
 select can_read_study_base(d) or has_study_grant(d)
$$;
-- Preserve the existing inline policy needed for INSERT ... RETURNING visibility.
create policy granted_study_read on public.documents for select to authenticated
 using(published and not snapshot and public.has_study_grant(id));
create function public.share_study_reference(source uuid,target uuid,expected_revision integer) returns uuid language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if not is_active_member() then raise exception 'forbidden'; end if;
 -- Serialize against editing/deletion and refuse stale user intent.
 select * into d from documents where id=source and owner=auth.uid() and published and not snapshot for update;
 if not found or not attends(target) then raise exception 'forbidden'; end if;
 if d.revision is distinct from expected_revision then raise exception '資料が更新されています。再読込して共有してください'; end if;
 insert into practice_studies(practice_id,document_id,shared_by) values(target,source,auth.uid()) on conflict(practice_id,document_id) do nothing;
 return source;
end$$;
create function public.unshare_study_reference(source uuid,target uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not is_active_member() or not exists(select 1 from documents where id=source and owner=auth.uid() and not snapshot) then raise exception 'forbidden'; end if;
 delete from practice_studies where practice_id=target and document_id=source;
end$$;

-- Old clients cannot create further practice copies. Private draft copying stays supported.
alter function public.begin_snapshot(uuid,uuid,integer) rename to begin_private_study_copy;
revoke all on function public.begin_private_study_copy(uuid,uuid,integer) from public,anon,authenticated;
create function public.begin_snapshot(source uuid,target uuid,expected_revision integer) returns jsonb language plpgsql security definer set search_path=public as $$
begin
 if target is not null then raise exception '共有方式が変更されました。画面を再読込してください'; end if;
 return begin_private_study_copy(source,null,expected_revision);
end$$;
create or replace function public.share_snapshot(source uuid,target uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare rev integer; job jsonb;
begin
 select revision into rev from documents where id=source and owner=auth.uid();
 if target is not null then return share_study_reference(source,target,rev); end if;
 -- Preserve the old image-free private-copy RPC contract as well as the UI path.
 job=begin_snapshot(source,null,rev);
 if jsonb_array_length(job->'files')>0 then raise exception '画像付き複製はbegin_snapshotで準備しStorageコピー後にfinish_snapshotを実行してください'; end if;
 perform finish_snapshot((job->>'id')::uuid);
 return (job->>'id')::uuid;
end$$;

-- Grant-only readers see reviews explicitly bound to their practice, never private
-- original threads or another practice's threads. Original viewers retain old rights.
alter table public.threads add column practice_id uuid references public.practices(id) on delete cascade;
create function public.can_read_study_thread(d uuid,p uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and (exists(select 1 from documents where id=d and owner=auth.uid()) or (p is null and can_read_study_base(d)) or (p is not null and has_study_grant(d,p)))
$$;
create or replace function public.thread_read(t uuid) returns boolean language sql stable security definer set search_path=public as $$
 select can_read_study_thread(document_id,practice_id) from threads where id=t
$$;
drop policy thread_read on public.threads;
create policy thread_read on public.threads for select to authenticated using(public.can_read_study_thread(document_id,practice_id));
drop policy thread_insert on public.threads;
create policy thread_insert on public.threads for insert to authenticated with check(author=auth.uid() and public.can_read_study_thread(document_id,practice_id)
 and (practice_id is null or public.has_study_grant(document_id,practice_id)));
drop policy thread_update on public.threads;
create policy thread_update on public.threads for update to authenticated using(author=auth.uid() and public.can_read_study_thread(document_id,practice_id)) with check(author=auth.uid() and public.can_read_study_thread(document_id,practice_id));

-- A grant exposes referenced source attachments only, excluding orphaned/private
-- pending objects under the same prefix. Private archives and decks keep their RLS.
create function public.study_image_referenced(path text) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from documents d where d.id=image_doc(path) and
 (exists(select 1 from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v where v#>>'{attrs,src}'=path)
 or d.metadata#>>'{deckSnapshot,image_path}'=path or d.metadata#>>'{opponentSnapshot,image_path}'=path))
$$;
create table public.study_deletions(id uuid primary key,owner uuid not null references public.profiles(id),created_at timestamptz not null default now());
alter table public.study_deletions enable row level security;
revoke all on public.study_deletions from public,anon,authenticated;
grant select on public.study_deletions to authenticated;
create policy deletion_receipt on public.study_deletions for select to authenticated using(public.is_active_member() and owner=auth.uid());
create function public.owns_study_deletion(d uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from study_deletions where id=d and owner=auth.uid())
$$;
drop policy image_read on storage.objects;
create policy image_read on storage.objects for select to authenticated using(bucket_id='study-images' and (
 (public.can_read(public.image_doc(name)) and (public.can_read_study_base(public.image_doc(name)) or public.study_image_referenced(name))
 and (not public.pending_study_image(name) or exists(select 1 from public.documents where id=public.image_doc(name) and owner=auth.uid())))
 or public.owns_study_deletion(public.image_doc(name))));
create policy deleted_study_image_delete on storage.objects for delete to authenticated using(bucket_id='study-images' and public.owns_study_deletion(public.image_doc(name)));
-- Direct DELETE is deliberately closed: even old clients must not delete images first.
drop policy doc_delete on public.documents;
create function public.delete_study(target uuid,expected_revision integer,expected_practices uuid[]) returns void language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if not is_active_member() then raise exception 'forbidden'; end if;
 if owns_study_deletion(target) then return; end if;
 select * into d from documents where id=target and owner=auth.uid() and published and not snapshot for update;
 if not found then raise exception 'forbidden'; end if;
 if d.revision is distinct from expected_revision then raise exception '資料が更新されています。再読込してください'; end if;
 if (select coalesce(array_agg(practice_id order by practice_id),'{}'::uuid[]) from practice_studies where document_id=target) is distinct from (select coalesce(array_agg(v order by v),'{}'::uuid[]) from unnest(expected_practices) v) then raise exception '共有先が変更されています。再読込して削除の影響を確認してください'; end if;
 insert into study_deletions(id,owner) values(target,auth.uid());
 delete from documents where id=target;
end$$;
create function public.finish_study_deletion(target uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not owns_study_deletion(target) then raise exception 'forbidden'; end if;
 if exists(select 1 from storage.objects where bucket_id='study-images' and image_doc(name)=target) then raise exception '画像回収が未完了です'; end if;
 delete from study_deletions where id=target;
end$$;
-- Disallow resurrecting a deleted ID while its cleanup receipt is live.
create function public.guard_deleted_study_id() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from study_deletions where id=new.id) then raise exception '削除済みの資料IDです'; end if;
 return new;
end$$;
create trigger guard_deleted_study_id before insert on public.documents for each row execute function public.guard_deleted_study_id();
revoke all on function public.can_read_study_base(uuid),public.has_study_grant(uuid,uuid),public.share_study_reference(uuid,uuid,integer),public.unshare_study_reference(uuid,uuid),public.begin_snapshot(uuid,uuid,integer),public.can_read_study_thread(uuid,uuid),public.study_image_referenced(text),public.owns_study_deletion(uuid),public.delete_study(uuid,integer,uuid[]),public.finish_study_deletion(uuid),public.guard_deleted_study_id() from public,anon;
grant execute on function public.can_read_study_base(uuid),public.has_study_grant(uuid,uuid),public.share_study_reference(uuid,uuid,integer),public.unshare_study_reference(uuid,uuid),public.begin_snapshot(uuid,uuid,integer),public.can_read_study_thread(uuid,uuid),public.study_image_referenced(text),public.owns_study_deletion(uuid),public.delete_study(uuid,integer,uuid[]),public.finish_study_deletion(uuid) to authenticated;
-- Prevent old image-first deletion clients from breaking an intact source.
drop policy original_image_delete on storage.objects;
create policy original_image_delete on storage.objects for delete to authenticated using(bucket_id='study-images'
 and not public.study_image_referenced(name)
 and exists(select 1 from public.documents where id=public.image_doc(name) and owner=auth.uid() and not snapshot));

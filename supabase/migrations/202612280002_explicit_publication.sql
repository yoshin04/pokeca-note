-- Business publication is independent of the upload/snapshot preparation flag.
-- Existing completed records retain their completed lifecycle; scope migration is a separate fixed-ID operation.
alter table public.documents add column publication_state text not null default 'published' check(publication_state in('draft','published'));
alter table public.documents alter column publication_state set default 'draft';
update public.documents set publication_state='draft' where not published;
-- Historical copies may become core-visible without losing the original round FK.
do $$declare c record;begin
 for c in select conname from pg_constraint where conrelid='public.documents'::regclass and contype='c' and pg_get_constraintdef(oid) like '%scope%practice%practice_id%' loop
  execute format('alter table public.documents drop constraint %I',c.conname);
 end loop;
end$$;
alter table public.documents add constraint study_practice_context check(
 (scope='practice' and practice_id is not null) or
 (scope='core' and (practice_id is null or snapshot)) or
 (scope='private' and practice_id is null));
create or replace function public.guard_study_publication() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='UPDATE' and old.publication_state='published' and new.publication_state<>'published' then
  raise exception '公開した座学は下書きに戻せません';
 end if;
 if current_user in('authenticated','anon') and
  ((tg_op='INSERT' and new.publication_state<>'draft') or
   (tg_op='UPDATE' and new.publication_state is distinct from old.publication_state)) then
  raise exception '公開操作から保存してください';
 end if;
 if new.publication_state='draft' and new.scope<>'private' then
  raise exception '下書きは自分のみで保存してください' using errcode='42501';
 end if;
 return new;
end$$;
revoke all on function public.guard_study_publication() from public,anon,authenticated;
create trigger publication_guard before insert or update on public.documents for each row execute function public.guard_study_publication();
create policy publication_visibility on public.documents as restrictive for select to authenticated
 using(owner=auth.uid() or publication_state='published');
create or replace function public.can_read_study_base(d uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from documents where id=d and
 ((owner=auth.uid() and (not published or publication_state='draft')) or
 (published and publication_state='published' and ((owner=auth.uid() and scope<>'practice') or
 (scope='core' and member_role() in('core','admin')) or(scope='practice' and attends(practice_id))))))
$$;
create or replace function public.has_study_grant(d uuid,p uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from practice_studies r join documents s on s.id=r.document_id
 where r.document_id=d and(p is null or r.practice_id=p) and s.published and s.publication_state='published' and not s.snapshot and attends(r.practice_id))
$$;
create or replace function public.share_study_reference(source uuid,target uuid,expected_revision integer) returns uuid language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if not is_active_member() then raise exception 'forbidden';end if;
 select * into d from documents where id=source and owner=auth.uid() and published and not snapshot for update;
 if not found or not attends(target) then raise exception 'forbidden';end if;
 if d.publication_state<>'published' then raise exception '公開した座学を選び、参加中の練習会へ共有してください';end if;
 if d.revision is distinct from expected_revision then raise exception '資料が更新されています。再読込して共有してください';end if;
 insert into practice_studies(practice_id,document_id,shared_by) values(target,source,auth.uid()) on conflict(practice_id,document_id) do nothing;
 return source;
end$$;
-- Stable preparation IDs remain private and visibly incomplete until the final save.
create or replace function public.create_document_once(target uuid,payload jsonb) returns public.documents
language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if not is_active_member() then raise exception 'forbidden';end if;
 insert into documents(id,owner,title,kind,scope,environment_id,body,plain,metadata,published,publication_state)
 values(target,auth.uid(),payload->>'title',payload->>'kind','private',(payload->>'environment_id')::uuid,payload->'body',payload->>'plain',coalesce(payload->'metadata','{}'::jsonb),false,'draft')
 on conflict(id)do nothing returning * into d;
 if d.id is null then select * into d from documents where id=target and owner=auth.uid() and not snapshot;end if;
 if d.id is null or d.owner is distinct from auth.uid() or d.snapshot then raise exception 'forbidden';end if;
 return d;
end$$;
revoke all on function public.create_document_once(uuid,jsonb) from public,anon;
grant execute on function public.create_document_once(uuid,jsonb) to authenticated;

-- Owner, active membership, audience, version, request replay and image validation are all checked here.
-- SECURITY DEFINER is restricted to this explicit transition; direct DML cannot publish a draft.
create or replace function public.edit_document(target uuid,expected_revision integer,payload jsonb)
returns public.documents language plpgsql security definer set search_path=public as $$
declare d documents;src text;intent text;next_state text;next_scope text;round_id uuid;request uuid;
begin
 if not is_active_member() then raise exception 'forbidden';end if;
 select * into d from documents where id=target and owner=auth.uid() and not snapshot for update;
 if not found then raise exception 'forbidden';end if;
 if exists(select 1 from snapshot_jobs where document_id=target) then raise exception '画像コピーの準備が完了していません';end if;
 intent:=coalesce(payload->>'publication_intent',case when d.publication_state='published' then 'update' else 'draft' end);
 request:=nullif(payload->>'request_id','')::uuid;
 round_id:=nullif(payload->>'publication_practice','')::uuid;
 if intent not in('draft','publish','update') then raise exception '保存操作が無効です';end if;
 if intent='draft' and d.publication_state='published' then raise exception '公開した座学は下書きに戻せません';end if;
 -- An acknowledged publication retry must not create another share or another document.
 if request is not null and d.last_save_request=request then
  delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}'from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")')v);
  return d;
 end if;
 if intent='publish' and d.publication_state='published' then raise exception '公開済みの座学は変更を保存してください';end if;
 if intent='update' and d.publication_state<>'published' then raise exception '下書き保存または公開を選んでください';end if;
 next_state:=case when intent='draft' then 'draft' else 'published' end;
 if intent='draft' then next_scope:='private';
 elsif intent='publish' then
  if member_role() in('core','admin') then next_scope:='core';
  else
   next_scope:='private';
   if round_id is null or not attends(round_id) then raise exception '参加中の練習会を選んでください';end if;
   perform 1 from participants where practice_id=round_id and user_id=auth.uid() for share;
   if not found then raise exception '参加中の練習会を選んでください';end if;
  end if;
 else
  next_scope:=coalesce(payload->>'scope',d.scope);
  if next_scope not in('private','core') or(next_scope='core' and member_role() not in('core','admin') and d.scope<>'core') then raise exception 'forbidden';end if;
 end if;
 if d.published and d.title is not distinct from payload->>'title' and d.kind is not distinct from payload->>'kind'
 and d.scope is not distinct from next_scope and d.publication_state=next_state
 and d.environment_id is not distinct from(payload->>'environment_id')::uuid
 and d.body is not distinct from payload->'body' and d.plain is not distinct from payload->>'plain'
 and d.metadata is not distinct from payload->'metadata' then
  delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")')v);
  return d;
 end if;
 if d.revision<>expected_revision then raise exception '別の編集が保存されています。再読込してください';end if;
 if intent='publish' and length(btrim(coalesce(payload->>'plain','')))=0 and not exists(select 1 from jsonb_path_query(payload->'body','strict $.** ? (@.type == "image")')) then raise exception '本文を入力してから公開してください';end if;
 for src in select distinct v#>>'{attrs,src}' from jsonb_path_query(payload->'body','strict $.** ? (@.type == "image")')v loop
  if src like 'data:%' or src like 'blob:%' then raise exception '画像のアップロードが未完了です';end if;
  if exists(select 1 from study_pending_uploads where path=src and owner=auth.uid()) and not exists(select 1 from storage.objects where bucket_id='study-images' and name=src) then raise exception '画像のアップロードが未完了です';end if;
 end loop;
 if intent='publish' and member_role()='guest' then
  insert into practice_studies(practice_id,document_id,shared_by) values(round_id,target,auth.uid()) on conflict(practice_id,document_id) do nothing;
 end if;
 update documents set title=payload->>'title',kind=payload->>'kind',scope=next_scope,publication_state=next_state,published=true,
 last_save_request=request,environment_id=(payload->>'environment_id')::uuid,body=payload->'body',plain=payload->>'plain',metadata=payload->'metadata'
 where id=target returning * into d;
 delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")')v);
 return d;
end$$;
revoke all on function public.edit_document(uuid,integer,jsonb) from public,anon;
grant execute on function public.edit_document(uuid,integer,jsonb) to authenticated;

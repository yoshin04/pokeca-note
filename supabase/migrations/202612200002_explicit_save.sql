-- Stable client-generated creation ID: retries never insert another document.
-- INVOKER preserves membership, owner, scope and snapshot RLS checks.
create function public.create_document_once(target uuid, payload jsonb)
returns public.documents language plpgsql security invoker set search_path=public as $$
declare d documents;
begin
 insert into documents(id,title,kind,scope,environment_id,body,plain,metadata)
 values(target,payload->>'title',payload->>'kind','private',(payload->>'environment_id')::uuid,
   payload->'body',payload->>'plain',coalesce(payload->'metadata','{}'::jsonb))
 on conflict(id) do nothing returning * into d;
 if d.id is null then
   select * into d from documents where id=target and owner=auth.uid() and not snapshot;
 end if;
 if d.id is null or d.owner is distinct from auth.uid() or d.snapshot then raise exception 'forbidden'; end if;
 return d;
end$$;
revoke all on function public.create_document_once(uuid,jsonb) from public,anon;
grant execute on function public.create_document_once(uuid,jsonb) to authenticated;

-- An upload journal keeps every interrupted upload discoverable and owner-only.
create table public.study_pending_uploads(
 path text primary key,
 document_id uuid not null references public.documents(id) on delete cascade,
 owner uuid not null default auth.uid() references public.profiles(id),
 created_at timestamptz not null default now(),
 check(public.image_doc(path)=document_id)
);
alter table public.study_pending_uploads enable row level security;
revoke all on public.study_pending_uploads from public,anon,authenticated;
grant select,insert,delete on public.study_pending_uploads to authenticated;
create policy pending_active on public.study_pending_uploads as restrictive for all to authenticated
 using(public.is_active_member()) with check(public.is_active_member());
create policy pending_read on public.study_pending_uploads for select to authenticated
 using(owner=auth.uid() and member_role() is not null);
create policy pending_insert on public.study_pending_uploads for insert to authenticated
 with check(owner=auth.uid() and exists(select 1 from documents where id=document_id and owner=auth.uid() and not snapshot));
create policy pending_delete on public.study_pending_uploads for delete to authenticated using(owner=auth.uid());
-- Use SECURITY DEFINER only for this boolean lookup: other members cannot enumerate journals.
create function public.pending_study_image(path text) returns boolean
 language sql stable security definer set search_path=public as $$
 select exists(select 1 from study_pending_uploads p where p.path=$1)
$$;
revoke all on function public.pending_study_image(text) from public,anon;
grant execute on function public.pending_study_image(text) to authenticated;
drop policy image_read on storage.objects;
create policy image_read on storage.objects for select to authenticated using(
 bucket_id='study-images' and public.can_read(public.image_doc(name)) and
 (not public.pending_study_image(name) or exists(select 1 from public.documents where id=public.image_doc(name) and owner=auth.uid()))
);

alter table public.documents add column last_save_request uuid;

-- Idempotent replay of an identical successful edit is acknowledged before revision checks.
-- A genuinely different edit retains optimistic concurrency protection.
create or replace function public.edit_document(target uuid,expected_revision integer,payload jsonb)
returns public.documents language plpgsql security invoker set search_path=public as $$
declare d documents; src text;
begin
 select * into d from documents where id=target and owner=auth.uid() and not snapshot for update;
 if not found then raise exception 'forbidden'; end if;
 if nullif(payload->>'request_id','')::uuid is not null and d.last_save_request=nullif(payload->>'request_id','')::uuid then
   delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v);
   return d;
 end if;
 if d.title is not distinct from payload->>'title' and d.kind is not distinct from payload->>'kind'
 and d.scope is not distinct from payload->>'scope' and d.environment_id is not distinct from (payload->>'environment_id')::uuid
 and d.body is not distinct from payload->'body' and d.plain is not distinct from payload->>'plain'
 and d.metadata is not distinct from payload->'metadata' then
   delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v);
   return d;
 end if;
 if d.revision<>expected_revision then raise exception '別の編集が保存されています。再読込してください'; end if;
 for src in select distinct v#>>'{attrs,src}' from jsonb_path_query(payload->'body','strict $.** ? (@.type == "image")') v loop
   if src like 'data:%' or src like 'blob:%' then raise exception '画像のアップロードが未完了です'; end if;
   if exists(select 1 from study_pending_uploads where path=src and owner=auth.uid())
     and not exists(select 1 from storage.objects where bucket_id='study-images' and name=src)
     then raise exception '画像のアップロードが未完了です'; end if;
 end loop;
 update documents set title=payload->>'title',kind=payload->>'kind',scope=payload->>'scope',
 last_save_request=nullif(payload->>'request_id','')::uuid,environment_id=(payload->>'environment_id')::uuid,body=payload->'body',plain=payload->>'plain',metadata=payload->'metadata'
 where id=target returning * into d;
 delete from study_pending_uploads where document_id=target and path in(select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v);
 return d;
end$$;

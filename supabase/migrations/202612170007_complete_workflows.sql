-- A snapshot is hidden until every independent Storage copy exists.
alter table documents add column published boolean not null default true;
create table snapshot_jobs(document_id uuid primary key references documents on delete cascade, owner uuid not null references profiles, files jsonb not null, created_at timestamptz not null default now());
alter table snapshot_jobs enable row level security;
create policy own_job on snapshot_jobs for select to authenticated using(owner=auth.uid());
create or replace function can_read(d uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from documents where id=d and ((not published and owner=auth.uid()) or (published and ((owner=auth.uid() and scope<>'practice') or (scope='core' and member_role() in ('core','admin')) or (scope='practice' and attends(practice_id))))))$$;
drop policy doc_read on documents;
create policy doc_read on documents for select to authenticated using((not published and owner=auth.uid()) or (published and ((owner=auth.uid() and scope<>'practice') or (scope='core' and member_role() in ('core','admin')) or (scope='practice' and attends(practice_id)))));
drop policy doc_insert on documents;
create policy doc_insert on documents for insert to authenticated with check(owner=auth.uid() and published and scope in ('private','core') and not snapshot and (scope='private' or member_role() in ('core','admin')));
drop policy doc_edit on documents;
create policy doc_edit on documents for update to authenticated using(owner=auth.uid() and not snapshot) with check(owner=auth.uid() and published and not snapshot and scope in ('private','core') and (scope='private' or member_role() in ('core','admin')));
create function rewrite_images(node jsonb, mapping jsonb) returns jsonb language plpgsql immutable set search_path=public as $$declare item jsonb; output jsonb; k text; begin
 if jsonb_typeof(node)='array' then output='[]'; for item in select value from jsonb_array_elements(node) loop output=output||jsonb_build_array(rewrite_images(item,mapping)); end loop; return output;
 elsif jsonb_typeof(node)='object' then
  if node->>'type'='image' then
   if not (mapping ? (node#>>'{attrs,src}')) then raise exception 'unmapped image'; end if;
   return jsonb_set(node,'{attrs,src}',mapping->(node#>>'{attrs,src}'));
  end if;
  output='{}'; for k,item in select key,value from jsonb_each(node) loop output=output||jsonb_build_object(k,rewrite_images(item,mapping)); end loop; return output;
 end if; return node;
end$$;
create function begin_snapshot(source uuid,target uuid,expected_revision integer) returns jsonb language plpgsql security definer set search_path=public as $$
declare d documents; dest uuid=gen_random_uuid(); files jsonb='[]'; mapping jsonb='{}'; src text; dst text; m jsonb; deck_row decks; key text; deck_id text;
begin
 select * into d from documents where id=source and owner=auth.uid() and not snapshot and published for share;
 if not found or not attends(target) then raise exception 'forbidden'; end if;
 if d.revision<>expected_revision then raise exception '資料が更新されています。再読込して共有してください'; end if;
 for src in select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v loop
  if image_doc(src) is distinct from d.id or not exists(select 1 from storage.objects where bucket_id='study-images' and name=src) then raise exception '画像の所有元が不正です'; end if;
  dst=dest::text||'/'||gen_random_uuid()::text;
  mapping=mapping||jsonb_build_object(src,dst); files=files||jsonb_build_array(jsonb_build_object('bucket','study-images','src',src,'dest',dst));
 end loop;
 m=d.metadata-'deckSnapshot'-'opponentSnapshot';
 foreach key in array array['deck','opponent'] loop
  deck_id=m->>key;
  if coalesce(deck_id,'')<>'' then
   select * into deck_row from decks where id::text=deck_id and owner=auth.uid();
   if not found then raise exception '共有する構築は自分の構築から選択してください'; end if;
   if coalesce(deck_row.image_path,'')<>'' then
    if image_doc(deck_row.image_path) is distinct from deck_row.id or not exists(select 1 from storage.objects where bucket_id='deck-images' and name=deck_row.image_path) then raise exception '構築画像の所有元が不正です'; end if;
    dst=dest::text||'/'||gen_random_uuid()::text;
    files=files||jsonb_build_array(jsonb_build_object('bucket','deck-images','src',deck_row.image_path,'dest',dst));
    deck_row.image_path=dst;
   end if;
   m=m||jsonb_build_object(key||'Snapshot',to_jsonb(deck_row)-'owner');
  end if;
 end loop;
 insert into documents(id,owner,title,kind,scope,practice_id,environment_id,body,plain,metadata,snapshot,published)
 values(dest,auth.uid(),d.title,d.kind,'practice',target,d.environment_id,rewrite_images(d.body,mapping),d.plain,m,true,false);
 insert into snapshot_jobs values(dest,auth.uid(),files,now());
 return jsonb_build_object('id',dest,'files',files);
end$$;
create function finish_snapshot(target uuid) returns void language plpgsql security definer set search_path=public as $$declare j snapshot_jobs; p uuid; begin
 select * into j from snapshot_jobs where document_id=target and owner=auth.uid() for update;
 if not found then raise exception 'forbidden'; end if;
 select practice_id into p from documents where id=target;
 if not attends(p) then raise exception '参加が取り消されています'; end if;
 if exists(select 1 from jsonb_array_elements(j.files) f where not exists(select 1 from storage.objects o where o.bucket_id='study-images' and o.name=f->>'dest')) then raise exception '画像コピーが未完了です'; end if;
 update documents set published=true where id=target; delete from snapshot_jobs where document_id=target;
end$$;
create function cancel_snapshot(target uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if not exists(select 1 from snapshot_jobs where document_id=target and owner=auth.uid()) then raise exception 'forbidden'; end if;
 if exists(select 1 from storage.objects where bucket_id='study-images' and image_doc(name)=target) then raise exception '先に準備中画像を削除してください'; end if;
 delete from documents where id=target and not published;
end$$;
create function staged_image(path text) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from snapshot_jobs j, jsonb_array_elements(j.files) f where j.owner=auth.uid() and f->>'dest'=path)$$;
create policy staged_upload on storage.objects for insert to authenticated with check(bucket_id='study-images' and staged_image(name));
create policy staged_delete on storage.objects for delete to authenticated using(bucket_id='study-images' and staged_image(name));
create or replace function share_snapshot(source uuid,target uuid) returns uuid language plpgsql security definer set search_path=public as $$declare r jsonb; rev integer; begin
 select revision into rev from documents where id=source and owner=auth.uid();
 r=begin_snapshot(source,target,rev);
 if jsonb_array_length(r->'files')>0 then raise exception '画像付き共有はbegin_snapshotで準備しStorageコピー後にfinish_snapshotを実行してください'; end if;
 perform finish_snapshot((r->>'id')::uuid); return (r->>'id')::uuid;
end$$;
-- Direct image deletion is restricted to the original owner, never shared copies.
create policy original_image_delete on storage.objects for delete to authenticated using(bucket_id='study-images' and exists(select 1 from documents where id=image_doc(name) and owner=auth.uid() and not snapshot));
create policy own_deck_image_delete on storage.objects for delete to authenticated using(bucket_id='deck-images' and exists(select 1 from decks where id=image_doc(name) and owner=auth.uid()));
create policy doc_delete on documents for delete to authenticated using(owner=auth.uid() and not snapshot);
create policy practice_update on practices for update to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
revoke update on practices from authenticated; grant update(title,location,starts,ends,environment_id) on practices to authenticated;
create function remove_participant(target uuid,member uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if not exists(select 1 from practices where id=target and owner=auth.uid()) or member=auth.uid() then raise exception 'forbidden'; end if;
 delete from participants where practice_id=target and user_id=member;
end$$;
create function create_practice(payload jsonb) returns uuid language plpgsql security definer set search_path=public as $$declare result uuid; begin
 if auth.uid() is null then raise exception 'forbidden'; end if;
 insert into practices(title,location,starts,ends,environment_id) values(payload->>'title',payload->>'location',(payload->>'starts')::timestamptz,(payload->>'ends')::timestamptz,(payload->>'environment_id')::uuid) returning id into result;
 insert into participants values(result,auth.uid()); return result;
end$$;
-- A stable scene identifier and game/player/turn tuple bind scene reviews.
alter table threads add column scene_id text;
alter table threads add column scene_context jsonb;
create or replace function validate_anchor() returns trigger language plpgsql security definer set search_path=public as $$declare d documents; scene jsonb; text_value text; begin
 select * into d from documents where id=new.document_id and published;
 if not found then raise exception 'forbidden'; end if;
 text_value=d.plain;
 if new.scene_id is not null then
  select s into scene from jsonb_array_elements(coalesce(d.metadata->'scenes','[]')) s where s->>'id'=new.scene_id;
  if scene is null or new.scene_context is distinct from jsonb_build_object('game',scene->>'game','player',scene->>'player','turn',scene->>'turn') then raise exception 'invalid scene boundary'; end if;
  text_value=coalesce(scene->>'action','')||E'\n'||coalesce(scene->>'inference','')||E'\n'||coalesce(scene->>'alternative','')||E'\n'||coalesce(scene->>'discussion','');
 elsif new.scene_context is not null then raise exception 'invalid scene boundary'; end if;
 if new.anchor is null then return new; end if;
 if new.anchor->>'documentId' is distinct from new.document_id::text or (new.anchor->>'revision')::integer is distinct from d.revision or new.anchor->>'text' is distinct from text_value or (new.anchor->>'from')::integer is null or (new.anchor->>'to')::integer is null or (new.anchor->>'from')::integer<0 or (new.anchor->>'to')::integer<=(new.anchor->>'from')::integer then raise exception 'invalid or stale anchor'; end if;
 if coalesce(length(new.anchor->>'quote'),0)=0 or (new.anchor->>'to')::integer>length(text_value) or substring(text_value from (new.anchor->>'from')::integer+1 for (new.anchor->>'to')::integer-(new.anchor->>'from')::integer) is distinct from new.anchor->>'quote' then raise exception 'invalid quote'; end if;
 return new;
end$$;
-- Enforce scene identity uniqueness; a removed scene leaves its old reviews orphaned, never moved.
create function validate_scenes() returns trigger language plpgsql as $$declare scenes jsonb=coalesce(new.metadata->'scenes','[]'); begin
 if jsonb_typeof(scenes)<>'array' then raise exception 'invalid scenes'; end if;
 if exists(select 1 from jsonb_array_elements(scenes) s where coalesce(s->>'id','')='' or coalesce(s->>'game','')='' or coalesce(s->>'player','')='' or coalesce(s->>'turn','')='') or (select count(*)<>count(distinct s->>'id') from jsonb_array_elements(scenes) s) then raise exception '場面ID・ゲーム・視点・ターンを確認してください'; end if;
 return new;
end$$;
create trigger validate_scenes before insert or update on documents for each row execute function validate_scenes();
revoke all on function begin_snapshot(uuid,uuid,integer),finish_snapshot(uuid),cancel_snapshot(uuid),remove_participant(uuid,uuid),create_practice(jsonb) from public;
grant execute on function begin_snapshot(uuid,uuid,integer),finish_snapshot(uuid),cancel_snapshot(uuid),remove_participant(uuid,uuid),create_practice(jsonb) to authenticated;

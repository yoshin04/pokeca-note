create or replace function begin_snapshot(source uuid,target uuid,expected_revision integer) returns jsonb language plpgsql security definer set search_path=public as $$
declare d documents; dest uuid=gen_random_uuid(); files jsonb='[]'; mapping jsonb='{}'; src text; dst text; m jsonb; deck_row decks; key text; deck_id text;
begin
 select * into d from documents where id=source and owner=auth.uid() and not snapshot and published for share;
 if not found or (target is not null and not attends(target)) then raise exception 'forbidden'; end if;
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
 values(dest,auth.uid(),d.title,d.kind,case when target is null then 'private' else 'practice' end,target,d.environment_id,rewrite_images(d.body,mapping),d.plain,m,target is not null,false);
 insert into snapshot_jobs values(dest,auth.uid(),files,now());
 return jsonb_build_object('id',dest,'files',files);
end$$;
create or replace function finish_snapshot(target uuid) returns void language plpgsql security definer set search_path=public as $$declare j snapshot_jobs; p uuid; begin
 select * into j from snapshot_jobs where document_id=target and owner=auth.uid() for update;
 if not found then raise exception 'forbidden'; end if;
 select practice_id into p from documents where id=target;
 if p is not null and not attends(p) then raise exception '参加が取り消されています'; end if;
 if exists(select 1 from jsonb_array_elements(j.files) f where not exists(select 1 from storage.objects o where o.bucket_id='study-images' and o.name=f->>'dest')) then raise exception '画像コピーが未完了です'; end if;
 update documents set published=true where id=target; delete from snapshot_jobs where document_id=target;
end$$;
create function edit_document(target uuid,expected_revision integer,payload jsonb) returns documents language plpgsql security invoker set search_path=public as $$declare d documents; begin
 select * into d from documents where id=target and owner=auth.uid() and not snapshot for update;
 if not found then raise exception 'forbidden'; end if;
 if d.revision<>expected_revision then raise exception '別の編集が保存されています。再読込してください'; end if;
 update documents set title=payload->>'title',kind=payload->>'kind',scope=payload->>'scope',environment_id=(payload->>'environment_id')::uuid,body=payload->'body',plain=payload->>'plain',metadata=payload->'metadata' where id=target returning * into d;
 return d;
end$$;
revoke all on function edit_document(uuid,integer,jsonb) from public;
grant execute on function edit_document(uuid,integer,jsonb) to authenticated;

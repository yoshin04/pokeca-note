alter function public.rewrite_images(jsonb,jsonb) stable;
create or replace function begin_snapshot(source uuid,target uuid,expected_revision integer) returns jsonb language plpgsql security definer set search_path=public as $$
declare d documents; dest uuid=gen_random_uuid(); files jsonb='[]'::jsonb; mapping jsonb='{}'::jsonb; src text; dst text; m jsonb; deck_row decks; key text; deck_id text; frozen jsonb;
begin
 select * into d from documents where id=source and owner=auth.uid() and not snapshot and published for share;
 if not found or (target is not null and not attends(target)) then raise exception 'forbidden'; end if;
 if d.revision<>expected_revision then raise exception '資料が更新されています。再読込して共有してください'; end if;
 for src in select distinct v#>>'{attrs,src}' from jsonb_path_query(d.body,'strict $.** ? (@.type == "image")') v loop
  if image_doc(src) is distinct from d.id or not exists(select 1 from storage.objects where bucket_id='study-images' and name=src) then raise exception '画像の所有元が不正です'; end if;
  dst=dest::text||'/'||gen_random_uuid()::text;
  mapping=mapping||jsonb_build_object(src,dst); files=files||jsonb_build_array(jsonb_build_object('bucket','study-images','src',src,'dest',dst));
 end loop;
 m=d.metadata;
 foreach key in array array['deck','opponent'] loop
  deck_id=m->>key;
  if coalesce(deck_id,'')<>'' then
   frozen=m->(key||'Snapshot');
   if frozen is not null then
    src=frozen->>'image_path';
    if coalesce(src,'')<>'' then
     if image_doc(src) is distinct from d.id or not exists(select 1 from storage.objects where bucket_id='study-images' and name=src) then raise exception '構築添付画像の所有元が不正です'; end if;
     dst=dest::text||'/'||gen_random_uuid()::text;
     files=files||jsonb_build_array(jsonb_build_object('bucket','study-images','src',src,'dest',dst));
     frozen=jsonb_set(frozen,'{image_path}',to_jsonb(dst));
    end if;
   else
    select * into deck_row from decks where id::text=deck_id and owner=auth.uid();
    if not found then raise exception '共有する構築は自分の構築から選択してください'; end if;
    if coalesce(deck_row.image_path,'')<>'' then
     if image_doc(deck_row.image_path) is distinct from deck_row.id or not exists(select 1 from storage.objects where bucket_id='deck-images' and name=deck_row.image_path) then raise exception '構築画像の所有元が不正です'; end if;
     dst=dest::text||'/'||gen_random_uuid()::text;
     files=files||jsonb_build_array(jsonb_build_object('bucket','deck-images','src',deck_row.image_path,'dest',dst));deck_row.image_path=dst;
    end if;
    frozen=to_jsonb(deck_row)-'owner';
   end if;
   m=m||jsonb_build_object(key||'Snapshot',frozen);
  end if;
 end loop;
 insert into documents(id,owner,title,kind,scope,practice_id,environment_id,body,plain,metadata,snapshot,published)
 values(dest,auth.uid(),d.title,d.kind,case when target is null then 'private' else 'practice' end,target,d.environment_id,rewrite_images(d.body,mapping),d.plain,m,target is not null,false);
 insert into snapshot_jobs values(dest,auth.uid(),files,now());
 return jsonb_build_object('id',dest,'files',files);
end$$;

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
 if m->>'unifiedBodyVersion'='1' then m=m-'advantage'-'unpleasant'-'response'-'deepDive'-'summary'-'analysis'-'scenes'; end if;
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
-- No stored document, snapshot, review or image is rewritten by this migration.
alter table environments drop constraint environments_marks_check;
alter table environments alter column latest_mark drop not null;
alter table environments add constraint environment_format_marks check((format='エクストラ' and cardinality(marks)=0 and latest_mark is null) or (format<>'エクストラ' and cardinality(marks)>0 and marks <@ string_to_array('A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z',',') and latest_mark is not null));
insert into environments(id,name,format,latest_mark,marks,starts) values('00000000-0000-0000-0000-000000000002','エクストラ','エクストラ',null,'{}','2026-12-17');
create or replace function choose_environment(target uuid) returns void language plpgsql security definer set search_path=public as $$begin if member_role() is distinct from 'admin' then raise exception 'forbidden'; end if; if not exists(select 1 from environments where id=target and format='スタンダード') then raise exception '現行にはスタンダード環境を選択してください'; end if; update settings set environment_id=target; end$$;
create or replace function validate_scenes() returns trigger language plpgsql as $$declare scenes jsonb=coalesce(new.metadata->'scenes','[]'); begin
 if new.metadata->>'unifiedBodyVersion'='1' then return new; end if;
 if jsonb_typeof(scenes)<>'array' then raise exception 'invalid scenes'; end if;
 if exists(select 1 from jsonb_array_elements(scenes) s where coalesce(s->>'id','')='' or coalesce(s->>'game','')='' or coalesce(s->>'player','')='' or coalesce(s->>'turn','')='') or (select count(*)<>count(distinct s->>'id') from jsonb_array_elements(scenes) s) then raise exception '場面ID・ゲーム・視点・ターンを確認してください'; end if; return new;
end$$;
create or replace function validate_anchor() returns trigger language plpgsql security definer set search_path=public as $$declare d documents; scene jsonb; text_value text; begin
 select * into d from documents where id=new.document_id and published;
 if not found then raise exception 'forbidden'; end if;
 text_value=d.plain;
 if new.scene_id is not null and d.metadata->>'unifiedBodyVersion'='1' then raise exception '旧ターンは本文へ統合されています'; end if;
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

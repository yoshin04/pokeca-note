alter table profiles add column status text not null default 'pending' check(status in ('pending','active','suspended'));
alter table profiles add column display_name text not null default '';
alter table profiles add column joined_at timestamptz not null default now();
update profiles p set display_name=left(coalesce(u.raw_user_meta_data->>'preferred_username',u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','未設定'),100) from auth.users u where u.id=p.id;
create or replace function enroll() returns trigger language plpgsql security definer set search_path=public as $$begin insert into profiles(id,display_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'preferred_username',new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','未設定'),100));return new;end$$;
create function is_active_member() returns boolean language sql stable security definer set search_path=public as $$select coalesce((select status='active' from profiles where id=auth.uid()),false)$$;
create or replace function member_role() returns text language sql stable security definer set search_path=public as $$select role from profiles where id=auth.uid() and status='active'$$;
create or replace function attends(p uuid) returns boolean language sql stable security definer set search_path=public as $$select is_active_member() and exists(select 1 from participants where practice_id=p and user_id=auth.uid())$$;
create or replace function can_read(d uuid) returns boolean language sql stable security definer set search_path=public as $$select is_active_member() and exists(select 1 from documents where id=d and ((not published and owner=auth.uid()) or (published and ((owner=auth.uid() and scope<>'practice') or (scope='core' and member_role() in ('core','admin')) or (scope='practice' and attends(practice_id))))))$$;
do $$declare t text;begin foreach t in array array['environments','settings','decks','deck_types','documents','practices','participants','threads','comments','snapshot_jobs','legacy_archives','legacy_deck_links'] loop execute format('create policy active_members_only on public.%I as restrictive for all to authenticated using(public.is_active_member()) with check(public.is_active_member())',t);end loop;end$$;
create policy approved_storage on storage.objects as restrictive for all to authenticated using(bucket_id not in ('study-images','deck-images') or public.is_active_member()) with check(bucket_id not in ('study-images','deck-images') or public.is_active_member());
create table member_invites(id uuid primary key default gen_random_uuid(),token_hash bytea not null unique,role text not null check(role in ('guest','core')),target_user uuid references profiles,created_by uuid not null references profiles,created_at timestamptz not null default now(),expires_at timestamptz not null,revoked_at timestamptz,used_by uuid references profiles,used_at timestamptz);
alter table member_invites enable row level security;
create function admin_members() returns jsonb language plpgsql security definer set search_path=public as $$declare result jsonb;begin
 if member_role() is distinct from 'admin' then raise exception 'forbidden';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name,'role',p.role,'status',p.status,'joined_at',p.joined_at,'provider',coalesce(u.raw_app_meta_data->>'provider','unknown')) order by p.joined_at),'[]') into result from profiles p join auth.users u on u.id=p.id;return result;
end$$;
create function admin_manage_member(target uuid,action text,value text default null) returns void language plpgsql security definer set search_path=public as $$declare p profiles;begin
 perform pg_advisory_xact_lock(873421);
 if member_role() is distinct from 'admin' then raise exception 'forbidden';end if;
 select * into p from profiles where id=target for update;if not found then raise exception 'メンバーが見つかりません';end if;
 if action not in ('approve','role','suspend','reactivate') then raise exception 'invalid action';end if;
 if action='role' and value not in ('admin','core','guest') then raise exception 'invalid role';end if;
 if action='approve' and (p.status<>'pending' or value not in ('core','guest')) then raise exception '承認時は一般ゲストかコアを明示してください';end if;
 if p.status='active' and p.role='admin' and (action='suspend' or (action='role' and value<>'admin')) and (select count(*) from profiles where status='active' and role='admin')<=1 then raise exception '最後の管理者は停止・降格できません';end if;
 if target=auth.uid() then raise exception '自分自身の役割・利用状態は変更できません';end if;
 if action='approve' then update profiles set status='active',role=value where id=target;
 elsif action='role' then if p.status<>'active' then raise exception '承認済みメンバーの役割だけ変更できます';end if;update profiles set role=value where id=target;
 elsif action='suspend' then update profiles set status='suspended' where id=target;
 elsif action='reactivate' then if p.status<>'suspended' then raise exception '停止中ではありません';end if;update profiles set status='active' where id=target;
 end if;
end$$;
create or replace function set_role(target uuid,value text) returns void language plpgsql security definer set search_path=public as $$begin perform admin_manage_member(target,'role',value);end$$;
create function create_member_invite(invite_role text default 'guest',hours integer default 72,target uuid default null) returns jsonb language plpgsql security definer set search_path=public as $$declare token text;result uuid;deadline timestamptz;begin
 if member_role() is distinct from 'admin' then raise exception 'forbidden';end if;
 if invite_role not in ('guest','core') or hours not between 1 and 168 then raise exception 'invalid invite';end if;
 if target is not null and not exists(select 1 from profiles where id=target and status='pending') then raise exception '対象は承認待ちユーザーを指定してください';end if;
 token=encode(extensions.gen_random_bytes(32),'hex');deadline=now()+make_interval(hours=>hours);
 insert into member_invites(token_hash,role,target_user,created_by,expires_at) values(extensions.digest(token,'sha256'),invite_role,target,auth.uid(),deadline) returning id into result;
 return jsonb_build_object('id',result,'token',token,'role',invite_role,'expires_at',deadline);
end$$;
create function admin_invites() returns jsonb language plpgsql security definer set search_path=public as $$declare result jsonb;begin
 if member_role() is distinct from 'admin' then raise exception 'forbidden';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'role',role,'target_user',target_user,'created_at',created_at,'expires_at',expires_at,'revoked_at',revoked_at,'used_by',used_by) order by created_at desc),'[]') into result from member_invites;return result;
end$$;
create function revoke_member_invite(target uuid) returns void language plpgsql security definer set search_path=public as $$begin
 if member_role() is distinct from 'admin' then raise exception 'forbidden';end if;
 update member_invites set revoked_at=now() where id=target and used_by is null;
end$$;
create function accept_member_invite(token text) returns void language plpgsql security definer set search_path=public as $$declare invite member_invites;p profiles;begin
 if auth.uid() is null then raise exception '先に本人のアカウントでログインしてください';end if;
 if token !~ '^[0-9a-f]{64}$' then raise exception '招待が無効・期限切れ・使用済みです';end if;
 select * into invite from member_invites where token_hash=extensions.digest(token,'sha256') for update;
 if not found or invite.revoked_at is not null or invite.used_by is not null or invite.expires_at<=now() or (invite.target_user is not null and invite.target_user<>auth.uid()) then raise exception '招待が無効・期限切れ・使用済みです';end if;
 select * into p from profiles where id=auth.uid() for update;
 if p.status='suspended' then raise exception '利用停止中です。管理者へ連絡してください';end if;
 if p.status<>'pending' then raise exception 'すでに承認済みです。役割の変更は管理者に依頼してください';end if;
 if not exists(select 1 from auth.users u where u.id=auth.uid() and (u.email_confirmed_at is not null or exists(select 1 from auth.identities i where i.user_id=u.id and i.provider='discord'))) then raise exception '本人確認済みの認証アカウントが必要です';end if;
 update profiles set status='active',role=invite.role where id=auth.uid();
 update member_invites set used_by=auth.uid(),used_at=now() where id=invite.id;
end$$;
revoke all on function admin_members(),admin_manage_member(uuid,text,text),create_member_invite(text,integer,uuid),admin_invites(),revoke_member_invite(uuid),accept_member_invite(text) from public;
grant execute on function admin_members(),admin_manage_member(uuid,text,text),create_member_invite(text,integer,uuid),admin_invites(),revoke_member_invite(uuid),accept_member_invite(text) to authenticated;
create or replace function begin_snapshot(source uuid,target uuid,expected_revision integer) returns jsonb language plpgsql security definer set search_path=public as $$
declare d documents; dest uuid=gen_random_uuid(); files jsonb='[]'::jsonb; mapping jsonb='{}'::jsonb; src text; dst text; m jsonb; deck_row decks; key text; deck_id text; frozen jsonb;
begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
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

create or replace function finish_snapshot(target uuid) returns void language plpgsql security definer set search_path=public as $$declare j snapshot_jobs; p uuid; begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 select * into j from snapshot_jobs where document_id=target and owner=auth.uid() for update;
 if not found then raise exception 'forbidden'; end if;
 select practice_id into p from documents where id=target;
 if p is not null and not attends(p) then raise exception '参加が取り消されています'; end if;
 if exists(select 1 from jsonb_array_elements(j.files) f where not exists(select 1 from storage.objects o where o.bucket_id='study-images' and o.name=f->>'dest')) then raise exception '画像コピーが未完了です'; end if;
 update documents set published=true where id=target; delete from snapshot_jobs where document_id=target;
end$$;

create or replace function cancel_snapshot(target uuid) returns void language plpgsql security definer set search_path=public as $$begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 if not exists(select 1 from snapshot_jobs where document_id=target and owner=auth.uid()) then raise exception 'forbidden'; end if;
 if exists(select 1 from storage.objects where bucket_id='study-images' and image_doc(name)=target) then raise exception '先に準備中画像を削除してください'; end if;
 delete from documents where id=target and not published;
end$$;

create or replace function remove_participant(target uuid,member uuid) returns void language plpgsql security definer set search_path=public as $$begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 if not exists(select 1 from practices where id=target and owner=auth.uid()) or member=auth.uid() then raise exception 'forbidden'; end if;
 delete from participants where practice_id=target and user_id=member;
end$$;
create or replace function create_practice(payload jsonb) returns uuid language plpgsql security definer set search_path=public as $$declare result uuid; begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 if auth.uid() is null then raise exception 'forbidden'; end if;
 insert into practices(title,location,starts,ends,environment_id) values(payload->>'title',payload->>'location',(payload->>'starts')::timestamptz,(payload->>'ends')::timestamptz,(payload->>'environment_id')::uuid) returning id into result;
 insert into participants values(result,auth.uid()); return result;
end$$;

create or replace function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; choices jsonb; begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 select * into d from deck_types where id=target;
 if not found or not coalesce((d.owner=auth.uid() or (d.owner is null and member_role()='admin')),false) then raise exception 'forbidden'; end if;
 choices=case when payload ? 'representative_pokemon' then payload->'representative_pokemon' when payload ? 'pokemon_id' then case when payload->>'pokemon_id' is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('id',(payload->>'pokemon_id')::integer,'name',payload->>'pokemon_name')) end else d.representative_pokemon end;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon',representative_pokemon=choices where id=target;
end$$;

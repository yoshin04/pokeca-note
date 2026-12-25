-- Practice links never approve membership or modify roles.
create table public.practice_join_links(
 id uuid primary key default gen_random_uuid(), practice_id uuid not null references public.practices(id) on delete cascade,
 token_hash bytea not null unique, created_by uuid not null references public.profiles(id),
 expires_at timestamptz not null, revoked_at timestamptz
);
alter table public.practice_join_links enable row level security;
revoke all on public.practice_join_links from public,anon,authenticated;
create function public.create_practice_join_link(target uuid,hours integer default 72) returns jsonb language plpgsql security definer set search_path=public as $$
declare p public.practices; token text; result uuid; deadline timestamptz;
begin
 if not public.is_active_member() then raise exception '承認済みの会員のみ利用できます'; end if;
 select * into p from public.practices where id=target and owner=auth.uid();
 if not found then raise exception 'forbidden'; end if;
 if hours is null or hours not between 1 and 168 or p.starts<=now() then raise exception '開始前の練習と1〜168時間の期限を指定してください'; end if;
 token=encode(extensions.gen_random_bytes(32),'hex'); deadline=least(now()+make_interval(hours=>hours),p.starts);
 insert into public.practice_join_links(practice_id,token_hash,created_by,expires_at) values(target,extensions.digest(token,'sha256'),auth.uid(),deadline) returning id into result;
 return jsonb_build_object('id',result,'token',token,'expires_at',deadline);
end$$;
create function public.list_practice_join_links(target uuid) returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.is_active_member() or not exists(select 1 from public.practices where id=target and owner=auth.uid()) then raise exception 'forbidden'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'expires_at',expires_at,'revoked_at',revoked_at) order by expires_at desc),'[]') into result from public.practice_join_links where practice_id=target;
 return result;
end$$;
create function public.revoke_practice_join_link(target uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if not public.is_active_member() then raise exception 'forbidden'; end if;
 update public.practice_join_links l set revoked_at=coalesce(l.revoked_at,now()) where l.id=target and exists(select 1 from public.practices p where p.id=l.practice_id and p.owner=auth.uid());
 if not found then raise exception 'forbidden'; end if;
end$$;
create function public.practice_join_link_info(token text) returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.is_active_member() then raise exception '承認済みの会員でログインしてください'; end if;
 if token is null or token !~ '^[0-9a-f]{64}$' then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 select jsonb_build_object('id',p.id,'title',p.title,'starts',p.starts,'environment_id',p.environment_id,'expires_at',l.expires_at) into result
 from public.practice_join_links l join public.practices p on p.id=l.practice_id where l.token_hash=extensions.digest(token,'sha256') and l.revoked_at is null and l.expires_at>now() and p.starts>now();
 if result is null then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 return result;
end$$;
create function public.join_practice_link(token text) returns uuid language plpgsql security definer set search_path=public as $$
declare link public.practice_join_links;
begin
 perform public.practice_join_link_info(token);
 select * into link from public.practice_join_links where token_hash=extensions.digest(token,'sha256') for update;
 if link.revoked_at is not null or link.expires_at<=now() or not exists(select 1 from public.practices where id=link.practice_id and starts>now()) then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 insert into public.participants(practice_id,user_id) values(link.practice_id,auth.uid()) on conflict do nothing;
 return link.practice_id;
end$$;
create table public.practice_plans(
 id uuid primary key default gen_random_uuid(), practice_id uuid not null, user_id uuid not null references public.profiles(id),
 used_type_id uuid references public.deck_types(id) on delete set null, opponent_type_id uuid references public.deck_types(id) on delete set null,
 status text not null check(status in ('draft','submitted','cancelled')), revision integer not null default 1 check(revision>0),
 unique(practice_id,user_id), foreign key(practice_id,user_id) references public.participants(practice_id,user_id) on delete cascade
);
alter table public.practice_plans enable row level security;
revoke all on public.practice_plans from public,anon,authenticated;
grant select on public.practice_plans to authenticated;
create policy own_plan_read on public.practice_plans for select to authenticated using(user_id=auth.uid() and public.is_active_member() and public.attends(practice_id));
create function public.save_practice_plan(target uuid,used_type uuid,opponent_type uuid,next_status text,expected_revision integer default 0) returns uuid language plpgsql security definer set search_path=public as $$
declare p public.practices; previous public.practice_plans; result uuid;
begin
 if not public.is_active_member() or not public.attends(target) then raise exception 'forbidden'; end if;
 perform 1 from public.participants where practice_id=target and user_id=auth.uid() for update;
 if not found then raise exception 'forbidden'; end if;
 select * into p from public.practices where id=target;
 if next_status is null or next_status not in ('draft','submitted','cancelled') then raise exception '予定の状態を確認してください'; end if;
 if next_status<>'cancelled' and p.starts<=now() then raise exception '予定の提出・変更期限は練習開始までです'; end if;
 if next_status='submitted' and (used_type is null or opponent_type is null) then raise exception '使用デッキと対面デッキを選択してください'; end if;
 if (used_type is not null and not exists(select 1 from public.deck_types where id=used_type and environment_id=p.environment_id and (owner is null or owner=auth.uid()))) or (opponent_type is not null and not exists(select 1 from public.deck_types where id=opponent_type and environment_id=p.environment_id and (owner is null or owner=auth.uid()))) then raise exception 'この回の環境に合うデッキ種類を選択してください'; end if;
 select * into previous from public.practice_plans where practice_id=target and user_id=auth.uid();
 if found and row(previous.used_type_id,previous.opponent_type_id,previous.status) is not distinct from row(used_type,opponent_type,next_status) then return previous.id; end if;
 if coalesce(previous.revision,0) is distinct from expected_revision then raise exception '予定が更新されています。再読込して確認してください'; end if;
 insert into public.practice_plans(practice_id,user_id,used_type_id,opponent_type_id,status) values(target,auth.uid(),used_type,opponent_type,next_status)
 on conflict(practice_id,user_id) do update set used_type_id=excluded.used_type_id,opponent_type_id=excluded.opponent_type_id,status=excluded.status,revision=practice_plans.revision+1 returning id into result;
 return result;
end$$;
revoke all on function public.create_practice_join_link(uuid,integer),public.list_practice_join_links(uuid),public.revoke_practice_join_link(uuid),public.practice_join_link_info(text),public.join_practice_link(text),public.save_practice_plan(uuid,uuid,uuid,text,integer) from public,anon;
grant execute on function public.create_practice_join_link(uuid,integer),public.list_practice_join_links(uuid),public.revoke_practice_join_link(uuid),public.practice_join_link_info(text),public.join_practice_link(text),public.save_practice_plan(uuid,uuid,uuid,text,integer) to authenticated;

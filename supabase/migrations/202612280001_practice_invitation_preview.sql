-- Explicit invitation label is separate from the private practice theme.
alter table public.practice_join_links add column public_name text check(public_name is null or (length(btrim(public_name)) between 1 and 120));
create function public.create_practice_invitation_link(target uuid,hours integer,invitation_name text) returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.is_active_member() then raise exception '承認済みの会員でログインしてください'; end if;
 if invitation_name is null or length(btrim(invitation_name)) not between 1 and 120 then raise exception '公開用の案内名を120文字以内で入力してください'; end if;
 result:=public.create_practice_join_link(target,hours);
 update public.practice_join_links set public_name=btrim(invitation_name) where id=(result->>'id')::uuid;
 return result;
end$$;
create function public.practice_invitation_preview(token text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
 if token is null or token !~ '^[0-9a-f]{64}$' then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 select jsonb_build_object('title',coalesce(l.public_name,'練習会への招待'),'starts',p.starts,'ends',p.ends,'location',p.location,'time_zone','Asia/Tokyo') into result
 from public.practice_join_links l join public.practices p on p.id=l.practice_id
 where l.token_hash=extensions.digest(token,'sha256') and l.revoked_at is null and l.expires_at>now() and p.starts>now();
 if result is null then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 return result;
end$$;
-- The approved-member compatibility descriptor must not bypass theme privacy.
create or replace function public.practice_join_link_info(token text) returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if not public.is_active_member() then raise exception '承認済みの会員でログインしてください'; end if;
 if token is null or token !~ '^[0-9a-f]{64}$' then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 select jsonb_build_object('id',p.id,'title',coalesce(l.public_name,'練習会への招待'),'starts',p.starts,'environment_id',p.environment_id,'expires_at',l.expires_at) into result
 from public.practice_join_links l join public.practices p on p.id=l.practice_id where l.token_hash=extensions.digest(token,'sha256') and l.revoked_at is null and l.expires_at>now() and p.starts>now();
 if result is null then raise exception '練習リンクが無効・期限切れ・失効済みです'; end if;
 return result;
end$$;
revoke all on function public.create_practice_invitation_link(uuid,integer,text),public.practice_invitation_preview(text) from public,anon,authenticated;
grant execute on function public.create_practice_invitation_link(uuid,integer,text) to authenticated;
grant execute on function public.practice_invitation_preview(text) to anon,authenticated;

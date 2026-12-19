-- Signed access tokens can outlive sign-out; also require the underlying Auth session.
create function has_auth_session() returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and exists(select 1 from auth.sessions s where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid() and (s.not_after is null or s.not_after>now()));
$$;
revoke all on function has_auth_session() from public;
grant execute on function has_auth_session() to authenticated;
create or replace function is_active_member() returns boolean language sql stable security definer set search_path=public as $$select has_auth_session() and coalesce((select status='active' from profiles where id=auth.uid()),false)$$;
create or replace function member_role() returns text language sql stable security definer set search_path=public as $$select role from profiles where id=auth.uid() and status='active' and has_auth_session()$$;
create policy live_auth_session on profiles as restrictive for select to authenticated using(has_auth_session());
create or replace function accept_member_invite(token text) returns void language plpgsql security definer set search_path=public as $$declare invite member_invites;p profiles;begin
 if not has_auth_session() then raise exception '認証セッションが失効しました。ログインし直してください';end if;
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
create or replace function inspect_member_invite(token text) returns jsonb language plpgsql security definer set search_path=public as $$declare i member_invites;begin
 if not has_auth_session() then raise exception '認証セッションが失効しました。ログインし直してください';end if;
 if auth.uid() is null then raise exception 'ログインが必要です';end if;
 select * into i from member_invites where token_hash=extensions.digest(token,'sha256');
 if not found or i.revoked_at is not null or i.used_by is not null or i.expires_at<=now() or (i.target_user is not null and i.target_user<>auth.uid()) then raise exception '招待が無効・期限切れ・使用済みです';end if;
 return jsonb_build_object('role',i.role,'expires_at',i.expires_at);
end$$;

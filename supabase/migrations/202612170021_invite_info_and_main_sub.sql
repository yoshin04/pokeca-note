create function inspect_member_invite(token text) returns jsonb language plpgsql security definer set search_path=public as $$declare i member_invites;begin
 if auth.uid() is null then raise exception 'ログインが必要です';end if;
 select * into i from member_invites where token_hash=extensions.digest(token,'sha256');
 if not found or i.revoked_at is not null or i.used_by is not null or i.expires_at<=now() or (i.target_user is not null and i.target_user<>auth.uid()) then raise exception '招待が無効・期限切れ・使用済みです';end if;
 return jsonb_build_object('role',i.role,'expires_at',i.expires_at);
end$$;
revoke all on function inspect_member_invite(text) from public;grant execute on function inspect_member_invite(text) to authenticated;
-- Only explicitly initialize the unchanged shared sample, not users or historical descriptors.
update deck_types set representative_pokemon='[{"id":887,"name":"ドラパルト"},{"id":477,"name":"ヨノワール"}]' where id='60000000-0000-0000-0000-000000000002' and owner is null and name='ボムドラパ' and representative_pokemon='[{"id":477,"name":"ヨノワール"},{"id":887,"name":"ドラパルト"}]'::jsonb;

-- No historic comment is treated as proof of a reviewed content version.
alter table public.documents add column content_version integer not null default 1 check(content_version>0);
create function public.guard_study_content_version() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='INSERT' then new.content_version=1;
 elsif row(new.body,new.plain,case when jsonb_typeof(new.metadata)='object' then new.metadata-'tags'-'status' else new.metadata end,new.kind,new.environment_id) is distinct from row(old.body,old.plain,case when jsonb_typeof(old.metadata)='object' then old.metadata-'tags'-'status' else old.metadata end,old.kind,old.environment_id) then new.content_version=old.content_version+1;
 else new.content_version=old.content_version; end if;
 return new;
end$$;
create trigger content_version_guard before insert or update on public.documents for each row execute function public.guard_study_content_version();

create table public.study_review_states (
 id uuid primary key default gen_random_uuid(),
 document_id uuid not null references public.documents(id) on delete cascade,
 user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 practice_id uuid references public.practices(id) on delete cascade,
 content_version integer not null check(content_version>0),
 method text not null check(method in ('comment','lgtm')),
 unique nulls not distinct(document_id,user_id,practice_id)
);
alter table public.study_review_states enable row level security;
revoke all on public.study_review_states from public,anon,authenticated;
grant select,insert,update,delete on public.study_review_states to authenticated;
create function public.can_review_study(d uuid,p uuid) returns boolean language sql stable security definer set search_path=public as $$
 select is_active_member() and exists(select 1 from public.documents where id=d and owner<>auth.uid() and published)
 and can_read_study_thread(d,p) and (p is null or has_study_grant(d,p))
$$;
revoke all on function public.can_review_study(uuid,uuid) from public,anon;
grant execute on function public.can_review_study(uuid,uuid) to authenticated;
create policy own_review_read on public.study_review_states for select to authenticated using(user_id=auth.uid() and public.can_review_study(document_id,practice_id));
create policy own_review_insert on public.study_review_states for insert to authenticated with check(user_id=auth.uid() and public.can_review_study(document_id,practice_id) and content_version=(select d.content_version from public.documents d where d.id=document_id));
create policy own_review_update on public.study_review_states for update to authenticated using(user_id=auth.uid() and public.can_review_study(document_id,practice_id)) with check(user_id=auth.uid() and public.can_review_study(document_id,practice_id) and content_version=(select d.content_version from public.documents d where d.id=document_id));
create policy own_review_delete on public.study_review_states for delete to authenticated using(user_id=auth.uid() and public.can_review_study(document_id,practice_id));

create function public.set_study_review(target uuid,practice uuid,expected_version integer,reviewed boolean) returns void language plpgsql security invoker set search_path=public as $$
declare current_version integer;
begin
 if not can_review_study(target,practice) then raise exception 'forbidden'; end if;
 if reviewed then
  select content_version into current_version from documents where id=target;
  if current_version is distinct from expected_version then raise exception '本文が更新されています。再読込して確認してください'; end if;
  insert into study_review_states(document_id,practice_id,content_version,method) values(target,practice,expected_version,'lgtm')
  on conflict(document_id,user_id,practice_id) do update set content_version=excluded.content_version,method=excluded.method;
 else delete from study_review_states where document_id=target and user_id=auth.uid() and practice_id is not distinct from practice;
 end if;
end$$;

create function public.post_versioned_study_review(target uuid,practice uuid,quote_anchor jsonb,comment_body text,request_id uuid,expected_version integer) returns uuid language plpgsql security invoker set search_path=public as $$
declare d documents; result uuid;
begin
 select * into d from documents where id=target;
 if not found or not is_active_member() or not can_read_study_thread(target,practice) then raise exception 'forbidden'; end if;
 if d.content_version is distinct from expected_version then raise exception '本文が更新されています。再読込して確認してください'; end if;
 result=post_study_review(target,practice,quote_anchor,comment_body,request_id);
 if d.owner<>auth.uid() then
  insert into study_review_states(document_id,practice_id,content_version,method) values(target,practice,expected_version,'comment')
  on conflict(document_id,user_id,practice_id) do update set content_version=excluded.content_version,method=excluded.method;
 end if;
 return result;
end$$;

create function public.post_versioned_study_reply(target_thread uuid,comment_body text,request_id uuid,expected_version integer) returns uuid language plpgsql security invoker set search_path=public as $$
declare t threads; d documents; c comments;
begin
 select * into t from threads where id=target_thread;
 if not found or not is_active_member() or not thread_read(target_thread) then raise exception 'forbidden'; end if;
 select * into d from documents where id=t.document_id;
 if d.content_version is distinct from expected_version then raise exception '本文が更新されています。再読込して確認してください'; end if;
 if request_id is null or length(btrim(coalesce(comment_body,'')))=0 then raise exception 'コメントを入力してください'; end if;
 insert into comments(id,thread_id,body) values(request_id,target_thread,comment_body) on conflict(id) do nothing;
 select * into c from comments where id=request_id;
 if not found or c.author<>auth.uid() or c.thread_id<>target_thread or c.body is distinct from comment_body then raise exception 'conflicting review request'; end if;
 if d.owner<>auth.uid() then
  insert into study_review_states(document_id,practice_id,content_version,method) values(d.id,t.practice_id,expected_version,'comment')
  on conflict(document_id,user_id,practice_id) do update set content_version=excluded.content_version,method=excluded.method;
 end if;
 return request_id;
end$$;
revoke all on function public.set_study_review(uuid,uuid,integer,boolean),public.post_versioned_study_review(uuid,uuid,jsonb,text,uuid,integer),public.post_versioned_study_reply(uuid,text,uuid,integer) from public,anon;
grant execute on function public.set_study_review(uuid,uuid,integer,boolean),public.post_versioned_study_review(uuid,uuid,jsonb,text,uuid,integer),public.post_versioned_study_reply(uuid,text,uuid,integer) to authenticated;

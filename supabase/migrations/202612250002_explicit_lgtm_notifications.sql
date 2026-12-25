-- Comments and reading never imply LGTM; keep historical method=comment rows private.
create or replace function public.post_versioned_study_review(target uuid,practice uuid,quote_anchor jsonb,comment_body text,request_id uuid,expected_version integer) returns uuid language plpgsql security invoker set search_path=public as $$
declare d documents;
begin
 select * into d from documents where id=target;
 if not found or not is_active_member() or not can_read_study_thread(target,practice) then raise exception 'forbidden'; end if;
 if d.content_version is distinct from expected_version then raise exception '本文が更新されています。再読込して確認してください'; end if;
 return post_study_review(target,practice,quote_anchor,comment_body,request_id);
end$$;
create or replace function public.post_versioned_study_reply(target_thread uuid,comment_body text,request_id uuid,expected_version integer) returns uuid language plpgsql security invoker set search_path=public as $$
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
 return request_id;
end$$;
-- Explicit LGTM may replace a hidden historical comment state without exposing it.
create or replace function public.set_study_review(target uuid,practice uuid,expected_version integer,reviewed boolean) returns void language plpgsql security definer set search_path=public as $$
declare current_version integer;
begin
 if not public.can_review_study(target,practice) then raise exception 'forbidden'; end if;
 if reviewed then
  select content_version into current_version from public.documents where id=target;
  if current_version is distinct from expected_version then raise exception '本文が更新されています。再読込して確認してください'; end if;
  insert into public.study_review_states(document_id,user_id,practice_id,content_version,method) values(target,auth.uid(),practice,expected_version,'lgtm')
  on conflict(document_id,user_id,practice_id) do update set content_version=excluded.content_version,method=excluded.method;
 else delete from public.study_review_states where document_id=target and user_id=auth.uid() and practice_id is not distinct from practice;
 end if;
end$$;
alter policy own_review_read on public.study_review_states using(user_id=auth.uid() and method='lgtm' and public.can_review_study(document_id,practice_id));
alter policy own_review_insert on public.study_review_states with check(user_id=auth.uid() and method='lgtm' and public.can_review_study(document_id,practice_id) and content_version=(select d.content_version from public.documents d where d.id=document_id));
alter policy own_review_update on public.study_review_states using(user_id=auth.uid() and public.can_review_study(document_id,practice_id)) with check(user_id=auth.uid() and method='lgtm' and public.can_review_study(document_id,practice_id) and content_version=(select d.content_version from public.documents d where d.id=document_id));

create table public.study_notifications(
 id uuid primary key default gen_random_uuid(),
 recipient uuid not null references public.profiles(id) on delete cascade,
 document_id uuid not null references public.documents(id) on delete cascade,
 thread_id uuid not null references public.threads(id) on delete cascade,
 comment_id uuid not null references public.comments(id) on delete cascade,
 kind text not null check(kind in ('comment','reply')),
 created_at timestamptz not null default now(),
 read_at timestamptz,
 unique(recipient,comment_id)
);
alter table public.study_notifications enable row level security;
revoke all on public.study_notifications from public,anon,authenticated;
grant select on public.study_notifications to authenticated;
grant update(read_at) on public.study_notifications to authenticated;
create policy notification_read on public.study_notifications for select to authenticated using(recipient=auth.uid() and public.is_active_member() and public.thread_read(thread_id));
create policy notification_mark on public.study_notifications for update to authenticated using(recipient=auth.uid() and public.is_active_member() and public.thread_read(thread_id)) with check(recipient=auth.uid() and public.is_active_member() and public.thread_read(thread_id));
create function public.notify_study_comment() returns trigger language plpgsql security definer set search_path=public as $$
declare t public.threads; owner_id uuid;
begin
 select * into t from public.threads where id=new.thread_id;
 select owner into owner_id from public.documents where id=t.document_id;
 insert into public.study_notifications(recipient,document_id,thread_id,comment_id,kind)
 select p.id,t.document_id,t.id,new.id,case when p.id=owner_id then 'comment' else 'reply' end
 from public.profiles p where p.status='active' and p.id<>new.author and p.id in (
   select owner_id union select t.author union select c.author from public.comments c where c.thread_id=t.id and c.id<>new.id
 ) on conflict(recipient,comment_id) do nothing;
 return new;
end$$;
revoke all on function public.notify_study_comment() from public,anon,authenticated;
create trigger study_comment_notification after insert on public.comments for each row execute function public.notify_study_comment();
create function public.set_study_notification_read(target uuid,seen boolean) returns void language plpgsql security invoker set search_path=public as $$
begin
 update public.study_notifications set read_at=case when seen then coalesce(read_at,now()) else null end where id=target;
 if not found then raise exception 'forbidden'; end if;
end$$;
revoke all on function public.set_study_notification_read(uuid,boolean) from public,anon;
grant execute on function public.set_study_notification_read(uuid,boolean) to authenticated;

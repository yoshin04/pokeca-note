-- Invoker rights deliberately retain the existing thread/comment RLS and anchor
-- trigger. The request UUID makes a lost-response retry one thread and comment.
create function public.post_study_review(target uuid,practice uuid,quote_anchor jsonb,comment_body text,request_id uuid) returns uuid language plpgsql security invoker set search_path=public as $$
declare t threads; c comments;
begin
 if auth.uid() is null or not is_active_member() then raise exception 'forbidden'; end if;
 if request_id is null or length(btrim(coalesce(comment_body,'')))=0 then raise exception 'コメントを入力してください'; end if;
 insert into threads(id,document_id,practice_id,anchor) values(request_id,target,practice,quote_anchor) on conflict(id) do nothing;
 select * into t from threads where id=request_id;
 if not found or t.author<>auth.uid() or t.document_id<>target or t.practice_id is distinct from practice or t.anchor is distinct from quote_anchor or t.scene_id is not null then raise exception 'conflicting review request'; end if;
 insert into comments(id,thread_id,body) values(request_id,request_id,comment_body) on conflict(id) do nothing;
 select * into c from comments where id=request_id;
 if not found or c.author<>auth.uid() or c.thread_id<>request_id or c.body is distinct from comment_body then raise exception 'conflicting review request'; end if;
 return request_id;
end$$;
revoke all on function public.post_study_review(uuid,uuid,jsonb,text,uuid) from public,anon;
grant execute on function public.post_study_review(uuid,uuid,jsonb,text,uuid) to authenticated;

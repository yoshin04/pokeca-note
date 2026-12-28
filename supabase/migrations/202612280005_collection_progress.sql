-- Persisted bounded candidate history supports fair rescan selection without changing facts.
create or replace function public.collection_claim(target uuid default null,schedule_enabled boolean default false)returns jsonb language plpgsql security definer set search_path=public as $$declare r metagame_collection_runs;token uuid=gen_random_uuid();begin
 perform pg_advisory_xact_lock(hashtext('pokeca.collection.queue'));
 update metagame_collection_runtime set enabled=schedule_enabled,last_seen=now(),next_planned=case when schedule_enabled then date_trunc('day',now())+interval'21 hours 17 minutes'+case when now()>=date_trunc('day',now())+interval'21 hours 17 minutes'then interval'1 day'else interval'0'end else null end where id;
 update metagame_collection_runs set status='blocked',finished_at=now(),lease=null,lease_until=null,failures='[{"reason":"queue_expired"}]' where status in('queued','fetching')and created_at<=now()-interval'48 hours'and(lease_until is null or lease_until<=now());
 if target is null then
  if coalesce((select requests from metagame_collection_budget where day=current_date),0)>=40 then return null;end if;
  if exists(select 1 from metagame_collection_runs where status='fetching'and lease_until>now())then return null;end if;
  insert into metagame_collection_runs(request_key,kind)values('daily:'||(now()at time zone'Asia/Tokyo')::date::text,'daily')on conflict(request_key)do nothing;
  select *into r from metagame_collection_runs where request_key='daily:'||(now()at time zone'Asia/Tokyo')::date::text for update;
  if r.status not in('queued','fetching')then
   select *into r from metagame_collection_runs where kind in('manual','retry')and(status='queued'or(status='fetching'and lease_until<=now()))and created_at>now()-interval'48 hours'order by created_at,id limit 1 for update;
  end if;
 else select *into r from metagame_collection_runs where id=target for update;end if;
 if r.id is null or r.status in('completed','partial','review','blocked')or(r.status='fetching'and r.lease_until>now())then return null;end if;
 update metagame_collection_runs set status='fetching',lease=token,lease_until=now()+interval'12 minutes',started_at=now()where id=r.id returning *into r;
 return (to_jsonb(r)-'request_key'-'created_by')||jsonb_build_object('processedAt',coalesce((select jsonb_object_agg(event_id,processed_at)from(select c.event_id,max(coalesce(j.finished_at,j.started_at,j.created_at))as processed_at from metagame_collection_candidates c join metagame_collection_runs j on j.id=c.run_id where coalesce(j.finished_at,j.started_at,j.created_at)>now()-interval'3 days' group by c.event_id order by max(coalesce(j.finished_at,j.started_at,j.created_at))desc limit 1000)attempts),'{}'),'pendingPages',coalesce((select jsonb_agg(url)from(select distinct value->>'url'as url from metagame_collection_runs j,lateral jsonb_array_elements(j.failures)where coalesce(j.finished_at,j.started_at,j.created_at)>now()-interval'3 days'and value->>'reason'in('page_limit','budget_exceeded','fetch_timeout','fetch_or_parse_failed')and value->>'url'~'^https://(pokecabook[.]com/archives/[0-9]{1,12}(/[1-8])?/?|pokekameshi[.]com/cityleague[0-9]{8}(/[1-8])?/)$'limit 12)pending),'[]'),'knownEventIds',coalesce((select jsonb_agg(event_id)from(select event_id from metagame_events order by updated_at desc limit 512)known),'[]'),'recentPages',coalesce((select jsonb_agg(url)from(select url from metagame_collection_pages where event_date>=(now()at time zone'Asia/Tokyo')::date-3 order by event_date desc limit 12)p),'[]'),'retryURLs',coalesce((select jsonb_agg(value->>'url')from metagame_collection_runs j,lateral jsonb_array_elements(j.failures)where j.id=r.retry_of),'[]'));
end$$;
revoke all on function public.collection_claim(uuid,boolean)from public,anon,authenticated;
grant execute on function public.collection_claim(uuid,boolean)to service_role;

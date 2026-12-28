-- Collection control plane: no provider HTML, cookies, tokens or personal posts.
alter table public.metagame_imports alter column created_by drop not null;
alter table public.metagame_imports add column actor_kind text not null default 'member' check(actor_kind in('member','collector'));
alter table public.metagame_imports add constraint metagame_import_actor check((actor_kind='member'and created_by is not null)or(actor_kind='collector'and created_by is null));
create function public._import_collected_metagame(request_key uuid,payload jsonb,actor uuid)returns jsonb language plpgsql security definer set search_path=public as $$
declare fp text;prior metagame_imports;e jsonb;old jsonb;r jsonb;existing jsonb;combined jsonb;sources jsonb;err text;
begin
 if request_key is null or payload is null or octet_length(payload::text)>2000000 then raise exception 'invalid input'using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtext('pokeca.metagame.import'));
 fp=encode(extensions.digest(payload::text,'sha256'),'hex');select *into prior from metagame_imports where id=request_key;
 if found then if prior.fingerprint<>fp then raise exception 'request key conflict'using errcode='22023';end if;return jsonb_build_object('status',prior.status,'id',prior.id,'replayed',true,'errorCode',prior.error_code);end if;
 begin
  if jsonb_typeof(payload)is distinct from 'array'or jsonb_array_length(payload)not between 1 and 64 or(select sum(jsonb_array_length(value->'results'))from jsonb_array_elements(payload))>4096 then raise exception 'invalid batch'using errcode='22023';end if;
  for e in select value from jsonb_array_elements(payload)loop
   e=validate_metagame_event(e);select data into old from metagame_events where event_id=e->>'eventId'for update;
   if found then
    if(old-'results')is distinct from(e-'results')then raise exception 'event conflict'using errcode='40001';end if;
    combined=old->'results';
    for r in select value from jsonb_array_elements(e->'results')loop
     select value into existing from jsonb_array_elements(combined)where value->>'key'=r->>'key';
     if exists(select 1 from jsonb_array_elements(combined)x where x->>'key'<>r->>'key'and x->>'deckId'=r->>'deckId')then raise exception 'result identity conflict'using errcode='40001';end if;
     if existing is null then combined=combined||jsonb_build_array(r);
     else
      if(existing-'sources'-'cards')is distinct from(r-'sources'-'cards')or(existing->'cards'<>'null'::jsonb and r->'cards'<>'null'::jsonb and existing->'cards'is distinct from r->'cards')then raise exception 'result conflict'using errcode='40001';end if;
      select jsonb_agg(value order by value::text)into sources from(select distinct value from jsonb_array_elements((existing->'sources')||(r->'sources')))q;
      if jsonb_array_length(sources)>8 then raise exception 'source limit'using errcode='22023';end if;
      r=existing||jsonb_build_object('cards',case when existing->'cards'='null'::jsonb then r->'cards'else existing->'cards'end,'sources',sources);
      select jsonb_agg(case when value->>'key'=r->>'key'then r else value end order by value->>'key')into combined from jsonb_array_elements(combined);
     end if;
    end loop;
    e=jsonb_set(e,'{results}',combined);e=validate_metagame_event(e);
    update metagame_events set data=e,revision=revision+1,updated_at=now()where event_id=e->>'eventId'and data is distinct from e;
   else insert into metagame_events(event_id,data)values(e->>'eventId',e);end if;
  end loop;
 exception when others then
  get stacked diagnostics err=returned_sqlstate;
  insert into metagame_imports(id,fingerprint,status,error_code,created_by,actor_kind)values(request_key,fp,'failed',err,actor,case when actor is null then 'collector'else 'member'end);
  return jsonb_build_object('status','failed','id',request_key,'errorCode',err);
 end;
 insert into metagame_imports(id,fingerprint,status,created_by,actor_kind)values(request_key,fp,'success',actor,case when actor is null then 'collector'else 'member'end);
 return jsonb_build_object('status','success','id',request_key);
end$$;

revoke all on function public._import_collected_metagame(uuid,jsonb,uuid)from public,anon,authenticated,service_role;
create or replace function public.import_metagame(request_key uuid,payload jsonb)returns jsonb language plpgsql security definer set search_path=public as $$begin
 if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;
 return _import_collected_metagame(request_key,payload,auth.uid());end$$;
create table public.metagame_collection_runs(
 id uuid primary key default gen_random_uuid(),request_key text unique not null,kind text not null check(kind in('daily','manual','retry')),created_by uuid references public.profiles(id),
 status text not null default 'queued' check(status in('queued','fetching','review','completed','partial','failed','blocked')),source_url text, retry_of uuid references public.metagame_collection_runs(id),
 created_at timestamptz not null default now(),started_at timestamptz,finished_at timestamptz,lease uuid,lease_until timestamptz,requests integer not null default 0,
 failures jsonb not null default '[]'check(jsonb_typeof(failures)='array'and jsonb_array_length(failures)<=30),summary jsonb not null default '{}'
);
create table public.metagame_collection_requests(
 request_key text primary key check(length(request_key)=73),run_id uuid not null references public.metagame_collection_runs(id)on delete cascade,
 created_by uuid not null references public.profiles(id),created_at timestamptz not null default now(),source_url text check(length(source_url)<=250),retry_of uuid
);
create table public.metagame_collection_candidates(
 id uuid primary key default gen_random_uuid(),run_id uuid not null references public.metagame_collection_runs(id),event_id text not null check(event_id~'^[0-9]{4,20}$'),label text not null check(length(label)<=160),
 payload jsonb not null check(octet_length(payload::text)<=500000),previous jsonb,issues jsonb not null check(jsonb_typeof(issues)='array'and jsonb_array_length(issues)<=12),
 status text not null check(status in('ready','incomplete','conflict','registered','duplicate','supplemented')),registered integer not null default 0,duplicates integer not null default 0,import_key uuid not null default gen_random_uuid(),unique(run_id,event_id)
);
create table public.metagame_collection_pages(url text primary key check(length(url)<=250),event_date date not null,last_seen timestamptz not null default now());
create table public.metagame_collection_budget(day date primary key,requests integer not null default 0);
create table public.metagame_collection_runtime(id boolean primary key default true check(id),enabled boolean not null default false,last_seen timestamptz,next_planned timestamptz);
insert into public.metagame_collection_runtime(id)values(true);
do $$declare t text;begin foreach t in array array['metagame_collection_runs','metagame_collection_requests','metagame_collection_candidates','metagame_collection_pages','metagame_collection_budget','metagame_collection_runtime']loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);
 end loop;end$$;
create function public.collection_preview(e jsonb)returns jsonb language sql immutable set search_path=public as $$select case when e is null then null else(e-'results')||jsonb_build_object('results',coalesce((select jsonb_agg((r-'cards')||jsonb_build_object('cards',null,'hasCards',r->'cards'<>'null'::jsonb))from jsonb_array_elements(e->'results')r),'[]'))end$$;
revoke all on function public.collection_preview(jsonb)from public,anon,authenticated,service_role;
create function public.collection_authorize()returns boolean language plpgsql stable security definer set search_path=public as $$begin if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;return true;end$$;
revoke all on function public.collection_authorize()from public,anon,authenticated,service_role;
grant execute on function public.collection_authorize()to authenticated;
create function public.collection_status(target uuid default null)returns jsonb language plpgsql stable security definer set search_path=public as $$begin
 if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;
 return jsonb_build_object('runtime',(select to_jsonb(r)from metagame_collection_runtime r),'runs',coalesce((select jsonb_agg(to_jsonb(r)-'lease'-'request_key'-'created_by'order by created_at desc)from(select *from metagame_collection_runs order by created_at desc limit 20)r),'[]'),'candidates',coalesce((select jsonb_agg((to_jsonb(c)-'import_key'-'payload'-'previous')||jsonb_build_object('payload',collection_preview(c.payload),'previous',collection_preview(c.previous),'cardLists',(select count(*)from jsonb_array_elements(c.payload->'results')r where r->'cards'<>'null'::jsonb),'differences',coalesce((select jsonb_agg(jsonb_build_object('deckId',r->>'deckId','beforeRank',v->'rank','beforeFamily',v->'family','cardsChanged',r->'cards'<>'null'::jsonb and v->'cards'<>'null'::jsonb and r->'cards'<>v->'cards'))from jsonb_array_elements(c.payload->'results')r join jsonb_array_elements(coalesce(c.previous->'results','[]'))v on r->>'deckId'=v->>'deckId'where(r-'sources'-'cards')is distinct from(v-'sources'-'cards')or(r->'cards'<>'null'::jsonb and v->'cards'<>'null'::jsonb and r->'cards'<>v->'cards')),'[]'))order by event_id)from metagame_collection_candidates c where run_id=coalesce(target,(select id from metagame_collection_runs order by created_at desc limit 1))),'[]'),'lastSuccess',(select max(created_at)from metagame_imports where status='success'));
end$$;
create function public.collection_enqueue(request_key uuid,source_url text default null,retry_of uuid default null)returns uuid language plpgsql security definer set search_path=public as $$declare found_id uuid;prior metagame_collection_requests;full_key text;begin
 if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;
 if request_key is null then raise exception 'invalid request'using errcode='22023';end if;
 full_key=auth.uid()::text||':'||request_key::text;
 perform pg_advisory_xact_lock(hashtext('pokeca.collection.queue'));
 select *into prior from metagame_collection_requests q where q.request_key=full_key;
 if found then
  if prior.source_url is distinct from collection_enqueue.source_url or prior.retry_of is distinct from collection_enqueue.retry_of then raise exception 'request key conflict'using errcode='22023';end if;
  return prior.run_id;
 end if;
 if source_url is not null and source_url!~'^https://(pokecabook[.]com/archives/[0-9]{1,12}(/([1-8]))?/?|pokekameshi[.]com/cityleague[0-9]{8}(/([1-8]))?/)$'then raise exception 'unsupported url'using errcode='22023';end if;
 if retry_of is not null and not exists(select 1 from metagame_collection_runs r where r.id=collection_enqueue.retry_of and jsonb_array_length(r.failures)>0)then raise exception 'nothing to retry'using errcode='22023';end if;
 if(select count(*)from metagame_collection_requests q where q.created_by=auth.uid()and q.created_at>=current_date)>=5 then raise exception 'rate limited'using errcode='54000';end if;
 select id into found_id from metagame_collection_runs r where r.kind in('manual','retry')and r.status='queued'and r.created_at>now()-interval'48 hours'and r.source_url is not distinct from collection_enqueue.source_url and r.retry_of is not distinct from collection_enqueue.retry_of order by r.created_at limit 1;
 if found_id is null then
  if exists(select 1 from metagame_collection_runs r where r.created_by=auth.uid()and r.created_at>now()-interval'30 seconds')then raise exception 'rate limited'using errcode='54000';end if;
  if exists(select 1 from metagame_collection_runs where status='fetching'and lease_until>now())then raise exception 'already running'using errcode='55000';end if;
  insert into metagame_collection_runs(request_key,kind,created_by,source_url,retry_of)values(full_key,case when collection_enqueue.retry_of is null then 'manual'else 'retry'end,auth.uid(),collection_enqueue.source_url,collection_enqueue.retry_of)returning id into found_id;
 end if;
 insert into metagame_collection_requests(request_key,run_id,created_by,source_url,retry_of)values(full_key,found_id,auth.uid(),collection_enqueue.source_url,collection_enqueue.retry_of);
 return found_id;
end$$;
create function public.collection_claim(target uuid default null,schedule_enabled boolean default false)returns jsonb language plpgsql security definer set search_path=public as $$declare r metagame_collection_runs;token uuid=gen_random_uuid();begin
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
 return (to_jsonb(r)-'request_key'-'created_by')||jsonb_build_object('pendingPages',coalesce((select jsonb_agg(url)from(select distinct value->>'url'as url from metagame_collection_runs j,lateral jsonb_array_elements(j.failures)where j.created_at>now()-interval'3 days'and value->>'reason'in('page_limit','budget_exceeded','fetch_timeout','fetch_or_parse_failed')and value->>'url'~'^https://(pokecabook[.]com/archives/[0-9]{1,12}(/[1-8])?/?|pokekameshi[.]com/cityleague[0-9]{8}(/[1-8])?/)$'limit 12)pending),'[]'),'knownEventIds',coalesce((select jsonb_agg(event_id)from(select event_id from metagame_events order by updated_at desc limit 512)known),'[]'),'recentPages',coalesce((select jsonb_agg(url)from(select url from metagame_collection_pages where event_date>=(now()at time zone'Asia/Tokyo')::date-3 order by event_date desc limit 12)p),'[]'),'retryURLs',coalesce((select jsonb_agg(value->>'url')from metagame_collection_runs j,lateral jsonb_array_elements(j.failures)where j.id=r.retry_of),'[]'));
end$$;
create function public.collection_consume(target uuid,token uuid)returns void language plpgsql security definer set search_path=public as $$begin
 perform pg_advisory_xact_lock(hashtext('pokeca.collection.budget'));
 if not exists(select 1 from metagame_collection_runs where id=target and lease=token and lease_until>now()and status='fetching'and requests<30)then raise exception 'run expired or request limit'using errcode='54000';end if;
 insert into metagame_collection_budget(day)values(current_date)on conflict(day)do nothing;
 update metagame_collection_budget set requests=requests+1 where day=current_date and requests<40;if not found then raise exception 'daily budget exceeded'using errcode='54000';end if;
 update metagame_collection_runs set requests=requests+1 where id=target;
end$$;
create function public.collection_conflicts(e jsonb)returns boolean language plpgsql stable security definer set search_path=public as $$declare old jsonb;r jsonb;x jsonb;begin
 select data into old from metagame_events where event_id=e->>'eventId';if old is null then return false;end if;
 if(old-'results')is distinct from(e-'results')then return true;end if;
 for r in select value from jsonb_array_elements(e->'results')loop
  select value into x from jsonb_array_elements(old->'results')where value->>'key'=r->>'key';
  if exists(select 1 from jsonb_array_elements(old->'results')v where v->>'deckId'=r->>'deckId'and v->>'key'<>r->>'key')or(x is not null and((x-'sources'-'cards')is distinct from(r-'sources'-'cards')or(x->'cards'<>'null'::jsonb and r->'cards'<>'null'::jsonb and x->'cards'is distinct from r->'cards')))then return true;end if;
 end loop;return false;end$$;
revoke all on function public.collection_conflicts(jsonb)from public,anon,authenticated,service_role;
create function public.collection_unchanged(e jsonb)returns boolean language plpgsql stable security definer set search_path=public as $$declare old jsonb;r jsonb;x jsonb;begin
 select data into old from metagame_events where event_id=e->>'eventId';if old is null or(old-'results')is distinct from(e-'results')then return false;end if;
 for r in select value from jsonb_array_elements(e->'results')loop
 select value into x from jsonb_array_elements(old->'results')where value->>'key'=r->>'key';
 if x is null or(x-'sources'-'cards')is distinct from(r-'sources'-'cards')or not((x->'sources')@>(r->'sources'))or(r->'cards'<>'null'::jsonb and r->'cards'is distinct from x->'cards')then return false;end if;
 end loop;return true;end$$;
revoke all on function public.collection_unchanged(jsonb)from public,anon,authenticated,service_role;
create function public.collection_store(target uuid,token uuid,records jsonb,failures jsonb,pages jsonb)returns jsonb language plpgsql security definer set search_path=public as $$
declare job metagame_collection_runs;item jsonb;e jsonb;problems jsonb;c metagame_collection_candidates;answer jsonb;old jsonb;n integer;dupes integer;outcome text;same boolean;begin
 select *into job from metagame_collection_runs where id=target for update;
 if job.id is null or token is null or job.lease is distinct from token or job.lease_until is null or job.lease_until<=now()or job.status<>'fetching'then raise exception 'expired worker'using errcode='42501';end if;
 if jsonb_typeof(records)is distinct from 'array'or jsonb_array_length(records)>40 or octet_length(records::text)>2000000 or jsonb_typeof(failures)is distinct from 'array'or jsonb_array_length(failures)>30 or octet_length(failures::text)>12000 or jsonb_typeof(pages)is distinct from 'array'or jsonb_array_length(pages)>20 then raise exception 'bounded collection required'using errcode='22023';end if;
 for item in select value from jsonb_array_elements(pages)loop
  if(item->>'url')!~'^https://(pokecabook[.]com/archives/[0-9]{1,12}(/[1-8])?/?|pokekameshi[.]com/cityleague[0-9]{8}(/[1-8])?/)$'or(item->>'date')::date not between(now()at time zone'Asia/Tokyo')::date-3 and(now()at time zone'Asia/Tokyo')::date then raise exception 'invalid page receipt'using errcode='22023';end if;
  insert into metagame_collection_pages(url,event_date)values(item->>'url',(item->>'date')::date)on conflict(url)do update set last_seen=now(),event_date=excluded.event_date;
 end loop;
 for item in select value from jsonb_array_elements(records)loop
  e=item->'event';problems=coalesce(item->'issues','[]');outcome='incomplete';
  if jsonb_typeof(problems)is distinct from 'array'or jsonb_array_length(problems)>12 or jsonb_typeof(e)is distinct from 'object'or coalesce(e->>'eventId','')!~'^[0-9]{4,20}$'or coalesce(length(item->>'label'),0)not between 1 and 160 then raise exception 'invalid candidate'using errcode='22023';end if;
  if problems='[]'then
   e=validate_metagame_event(e);outcome=case when collection_conflicts(e)then 'conflict'else 'ready'end;
   if outcome='conflict'then problems='["existing_conflict"]';end if;
  end if;
  select data into old from metagame_events where event_id=e->>'eventId';
  insert into metagame_collection_candidates(run_id,event_id,label,payload,previous,issues,status)values(job.id,e->>'eventId',item->>'label',e,old,problems,outcome)
  on conflict(run_id,event_id)do update set payload=excluded.payload,previous=excluded.previous,issues=excluded.issues,status=case when metagame_collection_candidates.status in('registered','duplicate','supplemented')and metagame_collection_candidates.payload=excluded.payload then metagame_collection_candidates.status else excluded.status end,import_key=case when metagame_collection_candidates.payload=excluded.payload then metagame_collection_candidates.import_key else gen_random_uuid()end
  returning *into c;
  if job.kind<>'daily'and c.status='ready'and collection_unchanged(e)then
   update metagame_collection_candidates set status='duplicate',duplicates=jsonb_array_length(e->'results'),registered=0 where id=c.id;
  end if;
  if job.kind='daily'and c.status='ready'then
   select count(*)into dupes from jsonb_array_elements(e->'results')r where exists(select 1 from jsonb_array_elements(coalesce(old->'results','[]'))v where v->>'deckId'=r->>'deckId');n=jsonb_array_length(e->'results')-dupes;
   same=collection_unchanged(e);
   answer=_import_collected_metagame(c.import_key,jsonb_build_array(e),null);
   update metagame_collection_candidates set status=case when answer->>'status'='success'then case when n>0 then 'registered'when same then 'duplicate'else 'supplemented'end else 'conflict'end,issues=case when answer->>'status'='success'then '[]'::jsonb else '["registration_failed"]'::jsonb end,registered=case when answer->>'status'='success'then n else 0 end,duplicates=case when answer->>'status'='success'then dupes else 0 end where id=c.id;
  end if;
 end loop;
 update metagame_collection_runs set failures=collection_store.failures,finished_at=now(),lease=null,lease_until=null,
 status=case when exists(select 1 from metagame_collection_candidates where run_id=job.id and status in('ready','incomplete','conflict'))then case when job.kind='daily'then 'partial'else 'review'end when jsonb_array_length(collection_store.failures)>0 then case when exists(select 1 from metagame_collection_candidates where run_id=job.id and status in('registered','duplicate','supplemented'))then 'partial'else 'failed'end when not exists(select 1 from metagame_collection_candidates where run_id=job.id)then 'failed'else 'completed'end,
 summary=(select jsonb_build_object('registered',coalesce(sum(registered),0),'duplicates',coalesce(sum(duplicates),0),'review',count(*)filter(where status in('ready','incomplete','conflict')),'failures',jsonb_array_length(collection_store.failures),'events',count(*))from metagame_collection_candidates where run_id=job.id)
 where id=job.id;return(select summary from metagame_collection_runs where id=job.id);
end$$;
create function public.collection_confirm(target uuid,candidates uuid[],request_key uuid)returns jsonb language plpgsql security definer set search_path=public as $$declare payload jsonb;result jsonb;c metagame_collection_candidates;before_count integer;unchanged_ids uuid[]=array[]::uuid[];begin
 if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;
 if request_key is null or coalesce(cardinality(candidates),0)not between 1 and 40 then raise exception 'choose candidates'using errcode='22023';end if;
 perform 1 from metagame_collection_runs where id=target and status in('review','partial','completed')for update;if not found then raise exception 'run busy or missing'using errcode='55000';end if;
 perform 1 from metagame_collection_candidates where run_id=target and id=any(candidates)order by id for update;
 if(select count(*)from metagame_collection_candidates where run_id=target and id=any(candidates))<>cardinality(candidates)or exists(select 1 from metagame_collection_candidates where id=any(candidates)and(status not in('ready','registered','duplicate','supplemented')or issues<>'[]'))then raise exception 'candidate requires review'using errcode='22023';end if;
 if not exists(select 1 from metagame_collection_candidates where id=any(candidates)and status='ready')then return jsonb_build_object('status','success','replayed',true);end if;
 select jsonb_agg(row_data.payload order by event_id)into payload from metagame_collection_candidates row_data where row_data.id=any(candidates)and row_data.run_id=target and row_data.status='ready';
 for c in select *from metagame_collection_candidates where id=any(candidates)and status='ready'loop
  if collection_unchanged(c.payload)then unchanged_ids=array_append(unchanged_ids,c.id);end if;
  select count(*)into before_count from jsonb_array_elements(c.payload->'results')r where exists(select 1 from metagame_events e,lateral jsonb_array_elements(e.data->'results')v where e.event_id=c.event_id and v->>'deckId'=r->>'deckId');
  update metagame_collection_candidates set duplicates=before_count,registered=jsonb_array_length(c.payload->'results')-before_count where id=c.id;
 end loop;
 result=_import_collected_metagame(request_key,payload,auth.uid());
 update metagame_collection_candidates set status=case when result->>'status'='success'then case when registered>0 then 'registered'when id=any(unchanged_ids)then 'duplicate'else 'supplemented'end else 'conflict'end,issues=case when result->>'status'='success'then '[]'::jsonb else '["existing_conflict"]'::jsonb end,registered=case when result->>'status'='success'then registered else 0 end,duplicates=case when result->>'status'='success'then duplicates else 0 end where id=any(candidates)and status='ready';
 update metagame_collection_runs set status=case when exists(select 1 from metagame_collection_candidates where run_id=target and status in('ready','incomplete','conflict'))then 'review'else 'completed'end,summary=(select jsonb_build_object('registered',coalesce(sum(registered),0),'duplicates',coalesce(sum(duplicates),0),'review',count(*)filter(where status in('ready','incomplete','conflict')),'events',count(*),'failures',jsonb_array_length(metagame_collection_runs.failures))from metagame_collection_candidates where run_id=target)where id=target;
 return result;
end$$;
revoke all on function public.collection_status(uuid),public.collection_enqueue(uuid,text,uuid),public.collection_confirm(uuid,uuid[],uuid),public.collection_claim(uuid,boolean),public.collection_consume(uuid,uuid),public.collection_store(uuid,uuid,jsonb,jsonb,jsonb)from public,anon,authenticated,service_role;
grant execute on function public.collection_status(uuid),public.collection_enqueue(uuid,text,uuid),public.collection_confirm(uuid,uuid[],uuid)to authenticated;
grant execute on function public.collection_claim(uuid,boolean),public.collection_consume(uuid,uuid),public.collection_store(uuid,uuid,jsonb,jsonb,jsonb)to service_role;

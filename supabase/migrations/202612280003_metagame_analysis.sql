-- Public-result facts only. No HTML, player names, article body or automated collector.
create table public.metagame_events(event_id text primary key check(event_id ~ '^[0-9]{4,20}$'),data jsonb not null,revision integer not null default 1,updated_at timestamptz not null default now());
create table public.metagame_imports(id uuid primary key,fingerprint text not null,status text not null check(status in('success','failed')),error_code text,created_at timestamptz not null default now(),created_by uuid not null references public.profiles(id));
create table public.metagame_practice_targets(id uuid primary key default gen_random_uuid(),user_id uuid not null default auth.uid() references public.profiles(id),practice_id uuid not null references public.practices(id)on delete cascade,family text not null,variant text not null default '',evidence jsonb not null,created_at timestamptz not null default now(),unique(user_id,practice_id,family,variant));
alter table public.metagame_events enable row level security;
alter table public.metagame_imports enable row level security;
alter table public.metagame_practice_targets enable row level security;
revoke all on public.metagame_events,public.metagame_imports,public.metagame_practice_targets from public,anon,authenticated;
grant select on public.metagame_events,public.metagame_imports,public.metagame_practice_targets to authenticated;
create policy metagame_event_read on public.metagame_events for select to authenticated using(public.is_active_member());
create policy metagame_import_read on public.metagame_imports for select to authenticated using(public.is_active_member()and public.member_role()='admin');
create policy metagame_target_read on public.metagame_practice_targets for select to authenticated using(public.is_active_member()and user_id=auth.uid());
create function public.validate_metagame_event(e jsonb)returns jsonb language plpgsql set search_path=public as $$
declare r jsonb;c jsonb;s jsonb;cards jsonb;results jsonb='[]';sources jsonb;event_date date;
begin
 if jsonb_typeof(e)is distinct from 'object'or jsonb_typeof(e->'results')is distinct from 'array'or jsonb_array_length(e->'results')not between 1 and 256 or coalesce(e->>'eventId','')!~'^[0-9]{4,20}$'then raise exception 'invalid event'using errcode='22023';end if;
 if coalesce(e->>'date','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$'then raise exception 'invalid date'using errcode='22023';end if;event_date=(e->>'date')::date;if to_char(event_date,'YYYY-MM-DD')is distinct from e->>'date'then raise exception 'invalid date'using errcode='22023';end if;
 if exists(select 1 from unnest(array['title','format','regulation','coverage'])k where coalesce(length(btrim(e->>k)),0)not between 1 and 160 or(e->>k)~'[[:cntrl:]]')then raise exception 'invalid event label'using errcode='22023';end if;
 for r in select value from jsonb_array_elements(e->'results')loop
  if r?'recordKind'and r->>'recordKind'<>'result'then raise exception 'article is not a result'using errcode='22023';end if;
  if coalesce(r->>'key','')!~'^[A-Za-z0-9_-]{1,64}$'or coalesce(r->>'deckId','')!~'^[A-Za-z0-9-]{1,100}$'or jsonb_typeof(r->'rank')is distinct from 'number'or(r->>'rank')::numeric<>(r->>'rank')::integer or(r->>'rank')::integer not between 1 and 256 or coalesce(length(btrim(r->>'family')),0)not between 1 and 120 or coalesce(length(r->>'variant'),0)>120 or(r->>'family')~'[[:cntrl:]]'or(r->>'variant')~'[[:cntrl:]]'then raise exception 'invalid result'using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(results)x where x->>'key'=r->>'key'or x->>'deckId'=r->>'deckId')then raise exception 'duplicate result identity'using errcode='22023';end if;
  cards=null;
  if r->'cards'is not null and r->'cards'<>'null'::jsonb then
   if jsonb_typeof(r->'cards')is distinct from 'array'or jsonb_array_length(r->'cards')not between 1 and 60 then raise exception 'invalid cards'using errcode='22023';end if;
   cards='[]';
   for c in select value from jsonb_array_elements(r->'cards')order by value->>'cardId'loop
    if coalesce(c->>'cardId','')!~'^[A-Za-z0-9_-]{1,80}$'or coalesce(length(btrim(c->>'name')),0)not between 1 and 120 or(c->>'name')~'[[:cntrl:]]'or jsonb_typeof(c->'count')is distinct from 'number'or(c->>'count')::numeric<>(c->>'count')::integer or(c->>'count')::integer not between 1 and 60 or exists(select 1 from jsonb_array_elements(cards)x where x->>'cardId'=c->>'cardId')then raise exception 'invalid card'using errcode='22023';end if;
    cards=cards||jsonb_build_array(jsonb_build_object('cardId',c->>'cardId','name',btrim(c->>'name'),'count',(c->>'count')::integer));
   end loop;
   if(select sum((x->>'count')::integer)from jsonb_array_elements(cards)x)<>60 then raise exception 'deck must have 60 cards'using errcode='22023';end if;
  end if;
  if jsonb_typeof(r->'sources')is distinct from 'array'or jsonb_array_length(r->'sources')not between 1 and 8 then raise exception 'invalid sources'using errcode='22023';end if;
  sources='[]';
  for s in select value from jsonb_array_elements(r->'sources')loop
   if coalesce(s->>'url','')!~'^https://[A-Za-z0-9][A-Za-z0-9.-]*(:443)?(/[^[:space:]#]*)?$'or length(s->>'url')>1000 or coalesce(length(btrim(s->>'rawClassification')),0)not between 1 and 160 or(s->>'rawClassification')~'[[:cntrl:]]'then raise exception 'invalid source'using errcode='22023';end if;
   sources=sources||jsonb_build_array(jsonb_build_object('url',s->>'url','rawClassification',s->>'rawClassification'));
  end loop;
  select jsonb_agg(value order by value::text)into sources from(select distinct value from jsonb_array_elements(sources))q;
  results=results||jsonb_build_array(jsonb_build_object('key',r->>'key','rank',(r->>'rank')::integer,'deckId',r->>'deckId','family',btrim(r->>'family'),'variant',btrim(coalesce(r->>'variant','')),'cards',cards,'sources',sources));
 end loop;
 select jsonb_agg(value order by value->>'key')into results from jsonb_array_elements(results);
 return jsonb_build_object('eventId',e->>'eventId','date',e->>'date','title',btrim(e->>'title'),'format',btrim(e->>'format'),'regulation',btrim(e->>'regulation'),'coverage',btrim(e->>'coverage'),'results',results);
end$$;
revoke all on function public.validate_metagame_event(jsonb)from public,anon,authenticated;
create function public.import_metagame(request_key uuid,payload jsonb)returns jsonb language plpgsql security definer set search_path=public as $$
declare fp text;prior metagame_imports;e jsonb;old jsonb;r jsonb;existing jsonb;combined jsonb;sources jsonb;err text;
begin
 if not is_active_member()or member_role()<>'admin'then raise exception 'forbidden'using errcode='42501';end if;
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
  insert into metagame_imports(id,fingerprint,status,error_code,created_by)values(request_key,fp,'failed',err,auth.uid());
  return jsonb_build_object('status','failed','id',request_key,'errorCode',err);
 end;
 insert into metagame_imports(id,fingerprint,status,created_by)values(request_key,fp,'success',auth.uid());
 return jsonb_build_object('status','success','id',request_key);
end$$;
create function public.metagame_snapshot()returns jsonb language plpgsql stable security definer set search_path=public as $$
declare answer jsonb;
begin
 if not is_active_member()then raise exception 'forbidden'using errcode='42501';end if;
 select jsonb_build_object('events',coalesce((select jsonb_agg(data order by data->>'date',event_id)from(select *from metagame_events order by data->>'date'desc,event_id limit 256)s),'[]'),'truncated',(select count(*)>256 from metagame_events),'lastSuccess',(select max(created_at)from metagame_imports where status='success'),'lastFailure',(select max(created_at)from metagame_imports where status='failed'),'history',case when member_role()='admin'then coalesce((select jsonb_agg(to_jsonb(h)order by created_at desc)from(select id,status,error_code,created_at from metagame_imports order by created_at desc limit 20)h),'[]')else '[]'::jsonb end)into answer;return answer;
end$$;
create function public.add_metagame_practice_target(target uuid,selected_family text,selected_variant text,starts date,ends date,format_name text,regulation_name text,coverage_name text)returns uuid language plpgsql security definer set search_path=public as $$
declare found_id uuid;evidence_ids jsonb;
begin
 if not is_active_member()or not attends(target)or not exists(select 1 from practices where id=target and practices.starts>=now())then raise exception 'forbidden'using errcode='42501';end if;
 if starts is null or ends is null or ends<starts or ends-starts>27 or length(selected_family)not between 1 and 120 or length(selected_variant)>120 then raise exception 'invalid window'using errcode='22023';end if;
 select jsonb_agg(event_id order by event_id)into evidence_ids from metagame_events e where(e.data->>'date')::date between starts and ends and e.data->>'format'=format_name and e.data->>'regulation'=regulation_name and e.data->>'coverage'=coverage_name and exists(select 1 from jsonb_array_elements(e.data->'results')r where r->>'family'=selected_family and(selected_variant=''or r->>'variant'=selected_variant));
 if evidence_ids is null then raise exception 'no evidence'using errcode='22023';end if;
 insert into metagame_practice_targets(user_id,practice_id,family,variant,evidence)values(auth.uid(),target,selected_family,selected_variant,jsonb_build_object('from',starts,'to',ends,'format',format_name,'regulation',regulation_name,'coverage',coverage_name,'eventIds',evidence_ids))on conflict(user_id,practice_id,family,variant)do nothing;
 select id into found_id from metagame_practice_targets where user_id=auth.uid()and practice_id=target and family=selected_family and variant=selected_variant;return found_id;
end$$;
create function public.remove_metagame_practice_target(target uuid)returns void language plpgsql security definer set search_path=public as $$begin
 if not is_active_member()then raise exception 'forbidden'using errcode='42501';end if;delete from metagame_practice_targets where id=target and user_id=auth.uid();end$$;
create function public.my_metagame_practice_targets(target uuid default null)returns setof public.metagame_practice_targets language sql stable security definer set search_path=public as $$select *from metagame_practice_targets where is_active_member()and user_id=auth.uid()and(target is null or practice_id=target)order by created_at desc limit 100$$;
revoke all on function public.import_metagame(uuid,jsonb),public.metagame_snapshot(),public.add_metagame_practice_target(uuid,text,text,date,date,text,text,text),public.remove_metagame_practice_target(uuid),public.my_metagame_practice_targets(uuid)from public,anon,authenticated;
grant execute on function public.import_metagame(uuid,jsonb),public.metagame_snapshot(),public.add_metagame_practice_target(uuid,text,text,date,date,text,text,text),public.remove_metagame_practice_target(uuid),public.my_metagame_practice_targets(uuid)to authenticated;

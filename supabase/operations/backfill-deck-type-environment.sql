-- Run inside ONE transaction after the additive migration.
-- Caller supplies a PRIVATE temp table deck_type_environment_targets(id uuid primary key)
-- with the audited ID set and SET LOCAL pokeca.expected_target_count='<audited count>'.
-- Never populate the target set from a live SELECT during application.
lock table environments, settings, deck_types in share row exclusive mode;
do $$
declare h uuid; candidates integer; affected integer; pointer uuid; expected integer;
begin
 expected=current_setting('pokeca.expected_target_count')::integer;
 if expected <= 0 or (select count(*) from deck_type_environment_targets)<>expected then
  raise exception 'Audited target set is missing or changed';
 end if;
 if (select count(*) from deck_types where id in (select id from deck_type_environment_targets))<>expected then
  raise exception 'An audited deck type is missing; re-audit before proceeding';
 end if;
 select count(*) into candidates from environments
 where format='スタンダード' and marks=array['H','I','J']::text[] and latest_mark='J' and name like 'H%';
 if candidates>1 then raise exception 'Ambiguous H environments'; end if;
 select environment_id into pointer from settings where id=true for update;
 if candidates=0 then
  if exists(select 1 from environments) or pointer is not null then
   raise exception 'Environment configuration changed; do not overwrite';
  end if;
  insert into environments(name,format,latest_mark,marks,starts)
  values('Hレギュ（本人指定）','スタンダード','J',array['H','I','J'],current_date) returning id into h;
 else
  select id into h from environments where format='スタンダード' and marks=array['H','I','J']::text[] and latest_mark='J' and name like 'H%';
 end if;
 if pointer is not null and pointer<>h then raise exception 'Current environment changed; do not overwrite'; end if;
 insert into settings(id,environment_id) values(true,h)
 on conflict(id) do update set environment_id=excluded.environment_id where settings.environment_id is null;
 update deck_types set environment_id=h
 where environment_id is null and id in (select id from deck_type_environment_targets);
 get diagnostics affected = row_count;
 raise notice 'Deck type backfill: % audited, % updated; assigned environments preserved',expected,affected;
end$$;

alter table deck_types add column pokemon_id integer check(pokemon_id between 1 and 20000);
alter table deck_types add column pokemon_name text check(length(pokemon_name) between 1 and 100);
alter table deck_types add column pokemon_source text check(pokemon_source='pokeapi-sprites');
alter table deck_types add constraint pokemon_choice_complete check((pokemon_id is null and pokemon_name is null and pokemon_source is null) or (pokemon_id is not null and pokemon_name is not null and pokemon_source is not null));
update deck_types set pokemon_id=case when id='60000000-0000-0000-0000-000000000003' then 257 when id='60000000-0000-0000-0000-000000000005' then 1021 else 887 end,pokemon_name=case when id='60000000-0000-0000-0000-000000000003' then 'バシャーモ' when id='60000000-0000-0000-0000-000000000005' then 'タケルライコ' else 'ドラパルト' end,pokemon_source='pokeapi-sprites' where owner is null and id in ('60000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000002','60000000-0000-0000-0000-000000000003','60000000-0000-0000-0000-000000000004','60000000-0000-0000-0000-000000000005');
create or replace function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; begin
 select * into d from deck_types where id=target;
 if not found or not coalesce((d.owner=auth.uid() or (d.owner is null and member_role()='admin')),false) then raise exception 'forbidden'; end if;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon',pokemon_id=(payload->>'pokemon_id')::integer,pokemon_name=case when payload->>'pokemon_id' is not null then payload->>'pokemon_name' else null end,pokemon_source=case when payload->>'pokemon_id' is not null then 'pokeapi-sprites' else null end where id=target;
end$$;

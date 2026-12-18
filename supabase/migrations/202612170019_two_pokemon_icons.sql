alter table deck_types add column representative_pokemon jsonb not null default '[]';
update deck_types set representative_pokemon=jsonb_build_array(jsonb_build_object('id',pokemon_id,'name',pokemon_name)) where pokemon_id is not null;
update deck_types set representative_pokemon='[{"id":477,"name":"ヨノワール"},{"id":887,"name":"ドラパルト"}]',pokemon_id=477,pokemon_name='ヨノワール' where id='60000000-0000-0000-0000-000000000002' and owner is null and pokemon_id=887;
create function validate_representative_pokemon() returns trigger language plpgsql as $$declare p jsonb; begin
 if new.pokemon_id is not null and (new.pokemon_id<1 or new.pokemon_id>20000) then raise check_violation using message='invalid Pokemon id'; end if;
 if tg_op='UPDATE' and new.representative_pokemon=old.representative_pokemon and (new.pokemon_id is distinct from old.pokemon_id or new.pokemon_name is distinct from old.pokemon_name) then new.representative_pokemon=case when new.pokemon_id is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('id',new.pokemon_id,'name',new.pokemon_name)) end; end if;
 if tg_op='INSERT' and new.representative_pokemon='[]'::jsonb and new.pokemon_id is not null then new.representative_pokemon=jsonb_build_array(jsonb_build_object('id',new.pokemon_id,'name',new.pokemon_name)); end if;
 if jsonb_typeof(new.representative_pokemon)<>'array' or jsonb_array_length(new.representative_pokemon)>2 then raise exception '代表ポケモンは最大2匹です'; end if;
 for p in select value from jsonb_array_elements(new.representative_pokemon) loop
  if jsonb_typeof(p->'id') is distinct from 'number' or (p->>'id')::numeric<>trunc((p->>'id')::numeric) or (p->>'id')::integer not between 1 and 20000 or coalesce(length(trim(p->>'name')),0) not between 1 and 100 then raise exception '代表ポケモンのIDと名前を確認してください'; end if;
 end loop;
 if (select count(*)<>count(distinct value->>'id') from jsonb_array_elements(new.representative_pokemon)) then raise exception '同じポケモンは重複できません'; end if;
 new.pokemon_id=(new.representative_pokemon#>>'{0,id}')::integer;new.pokemon_name=new.representative_pokemon#>>'{0,name}';new.pokemon_source=case when jsonb_array_length(new.representative_pokemon)>0 then 'pokeapi-sprites' else null end;
 return new;
end$$;
create trigger validate_representative_pokemon before insert or update on deck_types for each row execute function validate_representative_pokemon();
create or replace function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; choices jsonb; begin
 select * into d from deck_types where id=target;
 if not found or not coalesce((d.owner=auth.uid() or (d.owner is null and member_role()='admin')),false) then raise exception 'forbidden'; end if;
 choices=case when payload ? 'representative_pokemon' then payload->'representative_pokemon' when payload ? 'pokemon_id' then case when payload->>'pokemon_id' is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('id',(payload->>'pokemon_id')::integer,'name',payload->>'pokemon_name')) end else d.representative_pokemon end;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon',representative_pokemon=choices where id=target;
end$$;

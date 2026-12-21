-- Additive schema only. Existing rows stay unset until separately audited backfill.
alter table deck_types add column if not exists environment_id uuid references environments(id);

-- Defaults apply only to new rows; updates and existing frozen documents are untouched.
create or replace function initialize_deck_type_environment() returns trigger
language plpgsql security definer set search_path=public as $$begin
 if new.environment_id is null then
  select environment_id into new.environment_id from settings where id=true;
 end if;
 if new.environment_id is null then raise exception '現行レギュレーションが未設定です'; end if;
 return new;
end$$;
drop trigger if exists initialize_deck_type_environment on deck_types;
create trigger initialize_deck_type_environment before insert on deck_types
for each row execute function initialize_deck_type_environment();
revoke all on function initialize_deck_type_environment() from public;

create or replace function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; choices jsonb; begin if not is_active_member() then raise exception 'メンバーの承認が必要です'; end if;
 select * into d from deck_types where id=target for update;
 if not found or not coalesce((d.owner=auth.uid() or (d.owner is null and member_role()='admin')),false) then raise exception 'forbidden'; end if;
 if payload ? 'environment_id' and nullif(payload->>'environment_id','') is null then raise exception 'レギュレーションを選択してください'; end if;
 choices=case when payload ? 'representative_pokemon' then payload->'representative_pokemon' when payload ? 'pokemon_id' then case when payload->>'pokemon_id' is null then '[]'::jsonb else jsonb_build_array(jsonb_build_object('id',(payload->>'pokemon_id')::integer,'name',payload->>'pokemon_name')) end else d.representative_pokemon end;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon',representative_pokemon=choices,environment_id=case when payload ? 'environment_id' then (payload->>'environment_id')::uuid else d.environment_id end where id=target;
end$$;

revoke all on function edit_deck_type(uuid,jsonb) from public;
grant execute on function edit_deck_type(uuid,jsonb) to authenticated;

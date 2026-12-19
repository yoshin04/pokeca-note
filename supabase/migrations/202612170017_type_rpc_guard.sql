create or replace function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; begin
 select * into d from deck_types where id=target;
 if not found or not coalesce((d.owner=auth.uid() or (d.owner is null and member_role()='admin')),false) then raise exception 'forbidden'; end if;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon' where id=target;
end$$;

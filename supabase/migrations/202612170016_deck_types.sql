create table deck_types(id uuid primary key default gen_random_uuid(),owner uuid default auth.uid() references profiles,family text not null check(length(trim(family))>0),variant text not null default '',name text not null check(length(trim(name))>0),icon text not null default '◈' check(length(icon) between 1 and 8));
alter table deck_types enable row level security;
create policy type_read on deck_types for select to authenticated using(owner is null or owner=auth.uid());
create policy type_insert on deck_types for insert to authenticated with check(owner=auth.uid());
create policy type_update on deck_types for update to authenticated using(owner=auth.uid()) with check(owner=auth.uid());
insert into deck_types(id,owner,family,variant,name,icon) values
('60000000-0000-0000-0000-000000000001',null,'ドラパルト','','ドラパルト','ド'),
('60000000-0000-0000-0000-000000000002',null,'ドラパルト','ボムドラパ','ボムドラパ','ド'),
('60000000-0000-0000-0000-000000000003',null,'ドラパルト','バシャドラパ','バシャドラパ','ド'),
('60000000-0000-0000-0000-000000000004',null,'ドラパルト','クラハンドラパ','クラハンドラパ','ド'),
('60000000-0000-0000-0000-000000000005',null,'タケルライコ','','タケルライコ','ラ');
-- Old ids remain usable as kind ids; original deck/code/card/image rows are untouched.
insert into deck_types(id,owner,family,variant,name,icon) select id,owner,family,variant,case when variant='' then family else variant end,left(coalesce(nullif(mascot,''),'◈'),8) from decks on conflict(id) do nothing;
create function edit_deck_type(target uuid,payload jsonb) returns void language plpgsql security definer set search_path=public as $$declare d deck_types; begin
 select * into d from deck_types where id=target;
 if not found or not (d.owner=auth.uid() or (d.owner is null and member_role()='admin')) then raise exception 'forbidden'; end if;
 update deck_types set family=payload->>'family',variant=coalesce(payload->>'variant',''),name=payload->>'name',icon=payload->>'icon' where id=target;
end$$;
revoke all on function edit_deck_type(uuid,jsonb) from public;grant execute on function edit_deck_type(uuid,jsonb) to authenticated;
create table legacy_deck_links(document_id uuid primary key references documents on delete cascade,owner uuid not null references profiles,metadata jsonb not null,revision integer not null);
alter table legacy_deck_links enable row level security;
create policy legacy_links_owner on legacy_deck_links for select to authenticated using(owner=auth.uid());
create function archive_deck_links() returns trigger language plpgsql security definer set search_path=public as $$begin
 if new.metadata->>'deckTypeVersion'='1' then
  if old.metadata ?| array['deck','opponent','deckSnapshot','opponentSnapshot'] then insert into legacy_deck_links values(old.id,old.owner,old.metadata,old.revision) on conflict(document_id) do nothing; end if;
  new.metadata=new.metadata-'deck'-'opponent'-'deckSnapshot'-'opponentSnapshot';
 end if;return new;
end$$;
create trigger archive_deck_links before update on documents for each row execute function archive_deck_links();

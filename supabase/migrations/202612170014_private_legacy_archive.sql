-- Retain pre-conversion data without publishing hidden legacy text alongside an edited body.
create table legacy_archives(document_id uuid primary key references documents on delete cascade, owner uuid not null references profiles, body jsonb not null, plain text not null, metadata jsonb not null, revision integer not null);
alter table legacy_archives enable row level security;
create policy archive_owner_only on legacy_archives for select to authenticated using(owner=auth.uid());
create function archive_legacy_body() returns trigger language plpgsql security definer set search_path=public as $$begin
 if new.metadata->>'unifiedBodyVersion'='1' then
  if old.metadata ?| array['advantage','unpleasant','response','deepDive','summary','analysis','scenes'] then
   insert into legacy_archives values(old.id,old.owner,old.body,old.plain,old.metadata,old.revision) on conflict(document_id) do nothing;
  end if;
  new.metadata=new.metadata-'advantage'-'unpleasant'-'response'-'deepDive'-'summary'-'analysis'-'scenes';
 end if;
 return new;
end$$;
create trigger archive_legacy_body before update on documents for each row execute function archive_legacy_body();

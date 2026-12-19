create function public.validate_anchor() returns trigger language plpgsql security definer set search_path=public as $$
declare d documents;
begin
 if new.anchor is null then return new; end if;
 select * into d from documents where id=new.document_id;
 if new.anchor->>'documentId' is distinct from new.document_id::text
 or (new.anchor->>'revision')::integer is distinct from d.revision
 or new.anchor->>'text' is distinct from d.plain
 or (new.anchor->>'from')::integer < 0
 or (new.anchor->>'to')::integer <= (new.anchor->>'from')::integer
 then raise exception 'invalid or stale anchor'; end if;
 -- Offsets are Unicode code points, matching PostgreSQL substring.
 if length(new.anchor->>'quote')=0 or (new.anchor->>'to')::integer > length(d.plain) or substring(d.plain from (new.anchor->>'from')::integer+1 for (new.anchor->>'to')::integer-(new.anchor->>'from')::integer) is distinct from new.anchor->>'quote' then raise exception 'invalid quote'; end if;
 return new;
end$$;
create trigger validate_anchor before insert on threads for each row execute function public.validate_anchor();

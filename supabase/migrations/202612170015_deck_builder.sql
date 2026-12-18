alter table decks add column cards jsonb not null default '[]';
alter table decks add column representative_card_id text;
alter table decks add column card_source text not null default 'legacy';
alter table decks add column builder_status text not null default 'draft' check(builder_status in ('draft','count_ready'));
create function validate_deck_cards() returns trigger language plpgsql as $$declare item jsonb; total integer=0; begin
 if jsonb_typeof(new.cards)<>'array' then raise exception 'カード一覧は配列で指定してください'; end if;
 for item in select value from jsonb_array_elements(new.cards) loop
  if coalesce(item#>>'{card,id}','')='' or coalesce(item#>>'{card,name}','')='' or (item->>'count')::numeric<>trunc((item->>'count')::numeric) or (item->>'count')::integer not between 1 and 60 or item->>'count' is null then raise exception 'カードの枚数と識別子を確認してください'; end if;
  total=total+(item->>'count')::integer;
 end loop;
 if total>60 or (select count(*)<>count(distinct value#>>'{card,id}') from jsonb_array_elements(new.cards)) then raise exception 'カードの重複または60枚超過があります'; end if;
 if new.builder_status='count_ready' and total<>60 then raise exception '60枚のときだけ枚数条件を確定できます'; end if;
 if new.representative_card_id is not null and not exists(select 1 from jsonb_array_elements(new.cards) c where c#>>'{card,id}'=new.representative_card_id) then raise exception '代表カードはデッキ内から選択してください'; end if;
 return new;
end$$;
create trigger validate_deck_cards before insert or update on decks for each row execute function validate_deck_cards();

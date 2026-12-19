alter table decks add column image_path text;
insert into storage.buckets(id,name,public) values('deck-images','deck-images',false);
create policy deck_image_read on storage.objects for select to authenticated using(bucket_id='deck-images' and exists(select 1 from public.decks where id=public.image_doc(name) and owner=auth.uid()));
create policy deck_image_upload on storage.objects for insert to authenticated with check(bucket_id='deck-images' and exists(select 1 from public.decks where id=public.image_doc(name) and owner=auth.uid()));

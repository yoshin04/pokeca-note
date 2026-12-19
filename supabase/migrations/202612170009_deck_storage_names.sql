drop policy deck_image_read on storage.objects;
drop policy deck_image_upload on storage.objects;
drop policy own_deck_image_delete on storage.objects;
create policy deck_image_read on storage.objects for select to authenticated using(bucket_id='deck-images' and exists(select 1 from public.decks d where d.id=public.image_doc(storage.objects.name) and d.owner=auth.uid()));
create policy deck_image_upload on storage.objects for insert to authenticated with check(bucket_id='deck-images' and exists(select 1 from public.decks d where d.id=public.image_doc(storage.objects.name) and d.owner=auth.uid()));
create policy own_deck_image_delete on storage.objects for delete to authenticated using(bucket_id='deck-images' and exists(select 1 from public.decks d where d.id=public.image_doc(storage.objects.name) and d.owner=auth.uid()));

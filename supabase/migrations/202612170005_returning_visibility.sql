-- RETURNING must evaluate the new tuple, rather than querying the table via a
-- stable helper whose snapshot may not contain the row being inserted yet.
drop policy doc_read on documents;
create policy doc_read on documents for select to authenticated using(
 (owner=auth.uid() and scope<>'practice')
 or (scope='core' and public.member_role() in ('admin','core'))
 or (scope='practice' and public.attends(practice_id))
);

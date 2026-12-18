drop policy doc_edit on documents;
create policy doc_edit on documents for update to authenticated using(owner=auth.uid() and published and not snapshot) with check(owner=auth.uid() and published and not snapshot and scope in ('private','core') and (scope='private' or member_role() in ('core','admin')));

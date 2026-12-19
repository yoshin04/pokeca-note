begin;
create extension if not exists pgtap;
select plan(10);
create temp table deck_type_environment_targets(id uuid primary key) on commit drop;
insert into deck_types(id,owner,family,name) values
('81818181-8181-8181-8181-818181818181',null,'fixture','fixture'),
('82828282-8282-8282-8282-828282828282',null,'fixture','fixture'),
('83838383-8383-8383-8383-838383838383',null,'fixture','fixture');
update deck_types set environment_id=null where id in ('81818181-8181-8181-8181-818181818181','83838383-8383-8383-8383-838383838383');
update deck_types set environment_id='00000000-0000-0000-0000-000000000002' where id='82828282-8282-8282-8282-828282828282';
insert into deck_type_environment_targets values('81818181-8181-8181-8181-818181818181'),('82828282-8282-8282-8282-828282828282');
set local pokeca.expected_target_count='2';
create temp table before_documents as select * from documents;
\ir ../operations/backfill-deck-type-environment.sql
select is((select environment_id from deck_types where id='81818181-8181-8181-8181-818181818181'),'00000000-0000-0000-0000-000000000001'::uuid,'only targeted unset type is assigned H');
select is((select environment_id from deck_types where id='82828282-8282-8282-8282-828282828282'),'00000000-0000-0000-0000-000000000002'::uuid,'existing extra assignment preserved');
select is((select environment_id from deck_types where id='83838383-8383-8383-8383-838383838383'),null::uuid,'parallel untargeted type is excluded');
\ir ../operations/backfill-deck-type-environment.sql
select is((select count(*)::integer from environments),2,'rerun creates no environment duplicates');
select is((select environment_id from deck_types where id='81818181-8181-8181-8181-818181818181'),'00000000-0000-0000-0000-000000000001'::uuid,'rerun leaves targeted H assignment unchanged');
select is((select count(*)::integer from ((select * from documents except select * from before_documents) union all (select * from before_documents except select * from documents)) changes),0,'no document including fixed share changed');
update settings set environment_id='00000000-0000-0000-0000-000000000002' where id=true;
select throws_ok($operation$
\ir ../operations/backfill-deck-type-environment.sql
$operation$,'P0001','Current environment changed; do not overwrite','conflicting current pointer aborts operation');
select is((select environment_id from settings where id=true),'00000000-0000-0000-0000-000000000002'::uuid,'conflicting pointer is preserved');
update settings set environment_id='00000000-0000-0000-0000-000000000001' where id=true;
insert into environments(name,format,latest_mark,marks,starts) values('H fixture duplicate','スタンダード','J',array['H','I','J'],current_date);
select throws_ok($operation$
\ir ../operations/backfill-deck-type-environment.sql
$operation$,'P0001','Ambiguous H environments','ambiguous H is rejected');
select is((select count(*)::integer from environments),3,'failed operation creates no extra H');
select * from finish();
rollback;

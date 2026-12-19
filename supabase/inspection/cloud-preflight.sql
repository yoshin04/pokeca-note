-- Read-only inventory before any cloud migration. Counts only; no user content/identifiers.
-- An existing app/table, Auth user, Storage object or migration requires manual review.
begin read only;
select jsonb_build_object(
 'public_table_count',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')),
 'public_function_count',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'),
 'auth_user_count',(select count(*) from auth.users),
 'storage_bucket_count',(select count(*) from storage.buckets),
 'storage_object_count',(select count(*) from storage.objects),
 'migration_history_present',to_regclass('supabase_migrations.schema_migrations') is not null
) as preflight;
rollback;

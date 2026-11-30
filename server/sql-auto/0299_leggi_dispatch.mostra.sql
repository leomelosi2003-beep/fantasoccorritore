\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.auto_dispatch_org(uuid)'::regprocedure), E'\r', '', 'g');
select indexdef from pg_indexes where tablename = 'missions';
select last_autovacuum, last_autoanalyze, n_dead_tup from pg_stat_user_tables where relname = 'missions';

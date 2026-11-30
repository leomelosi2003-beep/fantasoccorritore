\pset pager off
\pset format unaligned
select p.proname, pg_get_function_identity_arguments(p.oid) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('auto_dispatch_org','auto_medical','run_tick_task');
select left(regexp_replace(query, '\s+', ' ', 'g'), 160) q, calls, round(mean_exec_time) ms, round(total_exec_time/1000) tot_s from pg_stat_statements order by total_exec_time desc limit 15;
select relname, seq_scan, seq_tup_read, n_live_tup, n_dead_tup from pg_stat_user_tables order by seq_tup_read desc limit 10;
select count(*) filter (where cardinality(coalesce(auto_base_ids,'{}'))>0) org_auto, count(*) tot from organizations;

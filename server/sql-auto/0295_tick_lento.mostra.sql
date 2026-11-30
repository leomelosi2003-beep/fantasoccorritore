\pset pager off
\pset format unaligned
\d tick_log
select * from tick_log order by at desc limit 25;
select task, cadence, last_run from tick_state order by task;
select left(query, 120) q, calls, round(mean_exec_time) ms, round(total_exec_time/1000) tot_s from pg_stat_statements order by total_exec_time desc limit 15;
select relname, seq_scan, seq_tup_read, n_live_tup, n_dead_tup, last_autoanalyze from pg_stat_user_tables order by seq_tup_read desc limit 10;

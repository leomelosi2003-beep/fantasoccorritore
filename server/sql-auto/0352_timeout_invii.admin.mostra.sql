\pset pager off
\pset format unaligned
select to_char(date_trunc('minute', start_time) - (extract(minute from start_time)::int % 10) * interval '1 minute', 'HH24:MI') dieci_min,
       round(avg(extract(epoch from end_time - start_time))) s_medio, max(round(extract(epoch from end_time - start_time))) s_max, count(*)
  from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'game-tick' and start_time > now() - interval '90 minutes' group by 1 order by 1;
select task, round(avg(ms)) ms_medio, max(ms) ms_max, count(*) from tick_log where at > now() - interval '30 minutes' group by task order by 2 desc;
select left(regexp_replace(query, '\s+', ' ', 'g'), 140) q, calls, round(mean_exec_time) ms, round(max_exec_time) max_ms from pg_stat_statements
 where query ilike '%claim_mission%' or query ilike '%call_helicopter%' order by calls desc limit 6;
select j.jobname, round(avg(extract(epoch from end_time - start_time))) s_medio, count(*) from cron.job_run_details d join cron.job j using (jobid)
 where start_time > now() - interval '1 hour' group by 1 order by 2 desc limit 8;
select pid, now() - query_start dur, wait_event_type, wait_event, left(query, 100) from pg_stat_activity where state <> 'idle' and pid <> pg_backend_pid() order by query_start limit 10;

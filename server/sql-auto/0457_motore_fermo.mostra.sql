-- 0457: motore fermo? cosa sta girando adesso nel database
select pid, usename, state, round(extract(epoch from now() - query_start)) sec, wait_event_type, wait_event, left(regexp_replace(query, '\s+', ' ', 'g'), 140) q
 from pg_stat_activity where state <> 'idle' and pid <> pg_backend_pid() order by query_start limit 25;
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec, left(return_message, 80)
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 8;
select * from tick_log order by at desc limit 12;

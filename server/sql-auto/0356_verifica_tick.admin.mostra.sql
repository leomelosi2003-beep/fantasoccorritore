\pset pager off
\pset format unaligned
select to_char(date_trunc('minute', start_time), 'HH24:MI') min, round(extract(epoch from end_time - start_time)) s, status from cron.job_run_details d join cron.job j using (jobid)
 where j.jobname = 'game-tick' and start_time > now() - interval '12 minutes' order by start_time;
select count(*) invii_ultimi_10min, count(*) filter (where not auto) dai_giocatori from mission_assignments where assigned_at > now() - interval '10 minutes';
select count(*) blocchi_attesa from pg_stat_activity where wait_event_type = 'Lock';

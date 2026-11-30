select to_char(date_trunc('minute', start_time) - (extract(minute from start_time)::int % 10) * interval '1 minute', 'HH24:MI') dieci_min,
       round(avg(extract(epoch from end_time - start_time) * 1000)) ms_medio, max(round(extract(epoch from end_time - start_time) * 1000)) ms_max
  from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'game-tick' and start_time > now() - interval '70 minutes' group by 1 order by 1;
select task, round(avg(ms)) ms_medio, max(ms) ms_max, count(*) from tick_log where at > now() - interval '15 minutes' group by task order by 2 desc;

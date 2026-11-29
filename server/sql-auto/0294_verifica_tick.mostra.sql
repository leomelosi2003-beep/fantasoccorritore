select to_char(date_trunc('hour', start_time), 'DD HH24') ora, round(avg(extract(epoch from end_time - start_time) * 1000)) ms_medio, count(*)
  from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'game-tick' and start_time > now() - interval '5 hours' group by 1 order by 1;
select phase, round(avg(ms)) ms, count(*) from (select * from tick_log where at > now() - interval '20 minutes') t group by phase order by 2 desc limit 8;

select 'nuovi_10min', count(*)::text from missions where created_at > now() - interval '10 minutes' and category::text <> 'mare'
union all select 'nuovi_in_mare', count(*)::text from missions where created_at > now() - interval '10 minutes' and category::text <> 'mare' and not on_land(location, 0)
union all select 'tick_ms_medio', round(avg(extract(epoch from end_time - start_time) * 1000))::text from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'game-tick' and start_time > now() - interval '10 minutes';

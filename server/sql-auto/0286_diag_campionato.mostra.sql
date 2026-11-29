select 'week_start' k, week_start()::text v
union all select 'now_rome', (now() at time zone 'Europe/Rome')::text
union all select 'cron', coalesce((select string_agg(status||' '||start_time::text||' '||left(coalesce(return_message,''),80), ' | ') from (select * from cron.job_run_details d join cron.job j using (jobid) where j.jobname='division-rollover' order by start_time desc limit 3) x),'nessuna esecuzione')
union all select 'history', coalesce((select string_agg(week::text||':'||c, ', ') from (select week, count(*) c from division_history group by week order by week) h),'vuota')
union all select 'serie', (select string_agg(division||' '||c, ', ') from (select division, count(*) c from org_divisions group by division order by division) d)
union all select 'pts_settimana', (select count(*)::text from division_points(week_start() - interval '7 days', week_start()));

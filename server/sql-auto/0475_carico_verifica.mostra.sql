-- 0475: verifica dopo la riduzione del carico
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 12;
select (select count(*) from mission_assignments a join organizations o on o.id = a.org_id where o.name ilike 'BOB.EMERGENCY%' and a.assigned_at > now() - interval '10 minutes') bob_10min,
       (select count(*) from mission_assignments a where a.assigned_at > now() - interval '10 minutes') tutti_10min;

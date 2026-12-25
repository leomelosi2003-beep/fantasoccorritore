-- 0486: lavori pg_cron che duplicano le fasi del motore: sono attivi?
select jobname, schedule, active, left(command, 60) comando,
  (select count(*) from cron.job_run_details d where d.jobid = j.jobid and d.start_time > now() - interval '1 hour') giri_ultima_ora
 from cron.job j order by active desc, jobname;

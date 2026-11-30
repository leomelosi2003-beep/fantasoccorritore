select j.jobname, j.schedule, count(*) runs_24h, round(avg(extract(epoch from end_time - start_time))) s_medio, round(sum(extract(epoch from end_time - start_time))/60) min_tot
  from cron.job j left join cron.job_run_details d on d.jobid = j.jobid and d.start_time > now() - interval '24 hours'
 where j.active group by 1,2 order by 5 desc nulls last;
select pg_size_pretty(pg_total_relation_size('missions')) missions, pg_size_pretty(pg_total_relation_size('mission_assignments')) assign,
  (select count(*) from mission_assignments) n_assign, (select count(*) from missions where status in ('aperta','completa','in_corso')) attivi;

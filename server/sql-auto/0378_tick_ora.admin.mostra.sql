select round(avg(extract(epoch from end_time - start_time))) s_medio, max(round(extract(epoch from end_time - start_time))) s_max, count(*)
  from cron.job_run_details d join cron.job j using (jobid) where j.jobname = 'game-tick' and start_time > now() - interval '1 hour';
select task, round(avg(ms)) ms_medio, max(ms) ms_max, count(*) from tick_log where at > now() - interval '1 hour' group by task order by 2 desc;
select (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and m.category::text not in ('mare','grande_evento')) aperti,
       (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and m.category::text not in ('mare','grande_evento') and m.opens_at < now() - interval '3 minutes'
          and not exists (select 1 from mission_assignments a where a.mission_id = m.id)) aperti_da_3min_senza_nessuno;

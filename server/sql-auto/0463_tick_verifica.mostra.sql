-- 0463: dopo il tempo massimo: durata giri e associazioni lente
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 10;
select to_char(l.at at time zone 'Europe/Rome','HH24:MI:SS') ora, coalesce(split_part(l.task, ' ', 1) || ' ' || o.name, l.task) fase, l.ms
 from tick_log l left join organizations o on o.id::text = split_part(l.task, ' ', 2) where l.at > now() - interval '15 minutes' order by l.at desc limit 25;

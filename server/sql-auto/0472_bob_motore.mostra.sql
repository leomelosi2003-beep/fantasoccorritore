-- 0472: seguito della 0470 (senza la funzione inesistente) + fasi lente del motore
 where o.name ilike 'BOB.EMERGENCY%' and a.assigned_at > now() - interval '30 hours' group by 1 order by 1;
select to_char(c.at at time zone 'Europe/Rome','DD/MM HH24:MI') ora, left(c.message, 160) msg, left(c.page, 40) pagina from client_errors c
 where c.org_id = (select id from organizations where name ilike 'BOB.EMERGENCY%') and c.at > now() - interval '24 hours' order by c.at desc limit 15;
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 6;
select to_char(l.at at time zone 'Europe/Rome','HH24:MI:SS') ora, coalesce(split_part(l.task, ' ', 1) || ' ' || o.name, l.task) fase, l.ms from tick_log l left join organizations o on o.id::text = split_part(l.task, ' ', 2) where l.at > now() - interval '20 minutes' order by l.ms desc limit 20;
select pid, usename, state, round(extract(epoch from now() - query_start)) sec, left(regexp_replace(query, '\s+', ' ', 'g'), 120) q from pg_stat_activity where state <> 'idle' and pid <> pg_backend_pid() order by query_start limit 12;
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec, left(return_message, 80)
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 12;
select (select count(*) from mission_assignments a join organizations o on o.id = a.org_id where o.name ilike 'BOB.EMERGENCY%' and a.assigned_at > now() - interval '15 minutes') bob_15min,
       (select count(*) from mission_assignments a where a.assigned_at > now() - interval '15 minutes') tutti_15min;

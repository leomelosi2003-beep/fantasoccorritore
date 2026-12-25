-- 0484: errori recenti sul server (25/12)
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 8;
select j.jobname, count(*) filter (where d.status = 'failed') falliti, count(*) totali, max(left(d.return_message, 120)) filter (where d.status = 'failed') ultimo_errore
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where d.start_time > now() - interval '24 hours' group by 1 having count(*) filter (where d.status = 'failed') > 0 order by 2 desc;
select left(c.message, 110) errore, count(*) volte, to_char(max(c.at) at time zone 'Europe/Rome','DD/MM HH24:MI') ultima from client_errors c where c.at > now() - interval '24 hours' group by 1 order by 2 desc limit 15;
select split_part(task, ' ', 1) fase, count(*), round(avg(ms)) media_ms, max(ms) from tick_log where at > now() - interval '1 hour' group by 1 order by 3 desc limit 10;
select count(*) regali_dati, sum(amount) from xmas_gifts where year = 2026;
select pid, usename, state, round(extract(epoch from now() - query_start)) sec, left(regexp_replace(query, '\s+', ' ', 'g'), 100) q from pg_stat_activity where state <> 'idle' and pid <> pg_backend_pid() order by query_start limit 10;

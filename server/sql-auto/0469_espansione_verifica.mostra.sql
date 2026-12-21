-- 0469: verifica espansione CVL
select to_char(at at time zone 'Europe/Rome','HH24:MI') ora, what, spent from cvl_espansione_log order by id;
select j.jobname, d.status, to_char(d.start_time at time zone 'Europe/Rome','HH24:MI') ora, left(d.return_message, 150) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
 where j.jobname = 'cvl-espansione' order by d.start_time desc limit 4;
select o.funds::bigint cassa, (select count(*) from vehicles v where v.org_id = o.id) mezzi, (select count(*) from bases b where b.org_id = o.id) sedi from organizations o where o.name = 'Croce Verde Livorno';

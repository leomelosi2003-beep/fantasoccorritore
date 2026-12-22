-- 0470: BOB segnala che il gioco e le sedi non funzionano: controllo generale
select o.funds::bigint, o.auto_enabled, cardinality(o.auto_base_ids) sedi_auto, to_char(o.auto_paid_until at time zone 'Europe/Rome','DD/MM HH24:MI') auto_pagato_fino,
  (select count(*) from bases b where b.org_id = o.id) sedi, (select count(*) from bases b where b.org_id = o.id and b.rent_debt > 0) sedi_con_debito,
  (select coalesce(sum(b.rent_debt),0)::bigint from bases b where b.org_id = o.id) debito_affitti,
  (select count(*) from vehicles v where v.org_id = o.id) mezzi, (select count(*) from vehicles v where v.org_id = o.id and v.status = 'disponibile') fermi,
  (select count(*) from vehicles v where v.org_id = o.id and v.issue_open) guasti,
  (select count(*) from mission_assignments a where a.org_id = o.id and a.assigned_at > now() - interval '1 hour') invii_ultima_ora,
  (select count(*) from mission_assignments a where a.org_id = o.id and a.assigned_at > now() - interval '1 hour' and not a.auto) invii_manuali_ora
 from organizations o where o.name ilike 'BOB.EMERGENCY%';
select my_crew_shortage_for(o.id) from organizations o where o.name ilike 'BOB.EMERGENCY%' and exists (select 1 from pg_proc where proname = 'my_crew_shortage_for');
select to_char(date_trunc('hour', a.assigned_at) at time zone 'Europe/Rome','DD/MM HH24') ora, count(*) from mission_assignments a join organizations o on o.id = a.org_id
 where o.name ilike 'BOB.EMERGENCY%' and a.assigned_at > now() - interval '30 hours' group by 1 order by 1;
select to_char(c.at at time zone 'Europe/Rome','DD/MM HH24:MI') ora, left(c.message, 160) msg, left(c.path, 40) pagina from client_errors c
 where c.org_id = (select id from organizations where name ilike 'BOB.EMERGENCY%') and c.at > now() - interval '24 hours' order by c.at desc limit 15;
select to_char(start_time at time zone 'Europe/Rome','HH24:MI:SS') inizio, status, round(extract(epoch from coalesce(end_time, now()) - start_time)) sec
 from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick' order by start_time desc limit 6;

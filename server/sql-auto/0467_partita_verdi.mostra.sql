-- 0467: partita verdi 2644 in corso: punteggi, bonus e job
select contest_score(mt.org_a, 'verdi', mt.starts_at, mt.ends_at) cvl, contest_score(mt.org_b, 'verdi', mt.starts_at, mt.ends_at) bob,
       contest_score_raw(mt.org_a, 'verdi', mt.starts_at, mt.ends_at) cvl_veri, contest_score_raw(mt.org_b, 'verdi', mt.starts_at, mt.ends_at) bob_veri
 from tournament_matches mt where mt.id = 2644;
select j.jobname, d.status, to_char(d.start_time at time zone 'Europe/Rome','HH24:MI') ora, left(d.return_message, 120) from cron.job_run_details d join cron.job j on j.jobid = d.jobid
 where j.jobname = 'cvl-tornei' order by d.start_time desc limit 4;
select count(*) sedi_senza_nessuno_entro_25km from hospitals h where not exists (select 1 from bases b where st_dwithin(b.location, h.location, 25000));
select pg_get_functiondef('public.contest_score'::regproc);

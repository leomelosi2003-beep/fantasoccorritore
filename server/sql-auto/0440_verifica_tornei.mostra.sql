-- 0440: verifica rinforzi CVL e vantaggio nei tornei
select to_char(at at time zone 'Europe/Rome','HH24:MI') ora, what, spent from cvl_rinforza_log order by id;
select j.jobname, d.status, to_char(d.start_time at time zone 'Europe/Rome','HH24:MI') ora, left(d.return_message, 100) msg from cron.job_run_details d join cron.job j on j.jobid = d.jobid
 where j.jobname in ('cvl-rinforza','cvl-tornei') order by d.start_time desc limit 8;
select o.funds::bigint cassa, (select count(*) from vehicles v where v.org_id = o.id) mezzi, (select count(*) from bases b where b.org_id = o.id) sedi,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and (vm.ordinaria or v.converted_ordinaria)) ordinarie
 from organizations o where o.name = 'Croce Verde Livorno';
select mt.id, t.kind, oa.name a, ob.name b, to_char(mt.starts_at at time zone 'Europe/Rome','HH24:MI') inizio,
  contest_score(mt.org_a, t.kind, mt.starts_at, mt.ends_at) pa, contest_score(mt.org_b, t.kind, mt.starts_at, mt.ends_at) pb
 from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a join organizations ob on ob.id = mt.org_b
 where now() between mt.starts_at and mt.ends_at and 'Croce Verde Livorno' in (oa.name, ob.name);

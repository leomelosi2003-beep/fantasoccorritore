select mt.id, oa.name a, mt.score_a, ob.name b, mt.score_b, mt.done, (select name from organizations where id = mt.winner_org) vincitore,
  (select status || ' ' || coalesce((select name from organizations where id = t.winner_org), '-') from tournaments t where t.id = 398) torneo,
  (select count(*) from cron.job where jobname = 'fix-1635') job_ancora_attivo
  from tournament_matches mt join organizations oa on oa.id = mt.org_a join organizations ob on ob.id = mt.org_b where mt.id = 1635;

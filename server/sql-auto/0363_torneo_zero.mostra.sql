\pset pager off
\pset format unaligned
select mt.id, mt.tournament_id, t.status, t.kind, mt.round, oa.name a, ob.name b, mt.starts_at::text, mt.ends_at::text, mt.done, mt.score_a, mt.score_b,
  contest_score(mt.org_a, t.kind, mt.starts_at, least(mt.ends_at, now())) live_a, case when mt.org_b is not null then contest_score(mt.org_b, t.kind, mt.starts_at, least(mt.ends_at, now())) end live_b,
  (select count(*) from mission_assignments x where x.org_id = mt.org_a and x.status = 'conclusa' and x.completed_at between mt.starts_at and least(mt.ends_at, now())) conclusi_a,
  (select count(*) from mission_assignments x where x.org_id = mt.org_b and x.status = 'conclusa' and x.completed_at between mt.starts_at and least(mt.ends_at, now())) conclusi_b
  from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a left join organizations ob on ob.id = mt.org_b
 where (oa.name ilike 'BOB%' or ob.name ilike 'BOB%' or oa.name ilike 'Croce Rosa Livorno%' or ob.name ilike 'Croce Rosa Livorno%') and mt.starts_at > now() - interval '8 hours'
 order by mt.starts_at desc limit 12;
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.contest_score(uuid,text,timestamptz,timestamptz)'::regprocedure), E'\r', '', 'g');

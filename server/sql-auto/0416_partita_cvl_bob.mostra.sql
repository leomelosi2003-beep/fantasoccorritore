\pset pager off
\pset format unaligned
select mt.id, mt.tournament_id, t.kind, t.status, mt.round, oa.name a, ob.name b, (mt.starts_at at time zone 'Europe/Rome')::text inizio, (mt.ends_at at time zone 'Europe/Rome')::text fine, mt.done,
  contest_score(mt.org_a, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_a, contest_score(mt.org_b, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_b,
  (select max(round) from tournament_matches x where x.tournament_id = t.id) turni_creati, t.ends_at::text fine_torneo
  from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a left join organizations ob on ob.id = mt.org_b
 where mt.ends_at > now() - interval '1 hour' and ((oa.name ilike 'BOB.E%' and ob.name = 'Croce Verde Livorno') or (ob.name ilike 'BOB.E%' and oa.name = 'Croce Verde Livorno'));

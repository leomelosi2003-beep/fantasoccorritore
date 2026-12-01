\pset pager off
\pset format unaligned
select mt.id, mt.tournament_id, t.status, t.kind, mt.round, mt.slot, oa.name a, ob.name b, mt.starts_at::text, mt.ends_at::text, mt.done, mt.score_a, mt.score_b, ow.name vincitore,
  case when not mt.done then contest_score(mt.org_a, t.kind, mt.starts_at, mt.ends_at) end live_a, case when not mt.done then contest_score(mt.org_b, t.kind, mt.starts_at, mt.ends_at) end live_b
  from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a left join organizations ob on ob.id = mt.org_b left join organizations ow on ow.id = mt.winner_org
 where ((oa.name ilike 'BOB%' and ob.name ilike 'Croce Rosa Livorno%') or (ob.name ilike 'BOB%' and oa.name ilike 'Croce Rosa Livorno%')) and mt.starts_at > now() - interval '1 day'
 order by mt.starts_at desc;

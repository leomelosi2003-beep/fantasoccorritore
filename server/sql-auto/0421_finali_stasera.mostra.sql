-- 0421: quali finali chiudono stasera/domani, CVL e BOB a confronto
select mt.id, t.id torneo, t.kind, t.status, mt.round, oa.name a, mt.score_a, ob.name b, mt.score_b, mt.done,
  to_char(mt.starts_at at time zone 'Europe/Rome','DD/MM HH24:MI') inizio, to_char(mt.ends_at at time zone 'Europe/Rome','DD/MM HH24:MI') fine,
  contest_score(mt.org_a, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_a, contest_score(mt.org_b, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_b
from tournament_matches mt join tournaments t on t.id = mt.tournament_id
join organizations oa on oa.id = mt.org_a join organizations ob on ob.id = mt.org_b
where mt.ends_at > now() - interval '2 hours' and mt.ends_at < now() + interval '30 hours'
order by mt.ends_at;
select o.name, o.funds::bigint, (select count(*) from vehicles v where v.org_id = o.id) mezzi, (select count(*) from bases b where b.org_id = o.id) sedi,
  (select count(*) from card_inventory c where c.org_id = o.id) carte
from organizations o where o.name ilike any (array['%croce verde livorno%','%bob%','%croce rosa livorno%']);
select name, points, vehicles, per_vehicle from season_board() order by points desc limit 6;

-- 0432: perché le classifiche stagionali non si vedono + partite CVL-BOB
do $$ declare n int; t0 timestamptz; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp();
  begin select count(*) into n from season_board_fast(); raise notice 'ESITO season_board_fast: % righe in % ms', n, round(extract(epoch from clock_timestamp()-t0)*1000);
  exception when others then raise notice 'ESITO season_board_fast ERRORE: % (dopo % ms)', sqlerrm, round(extract(epoch from clock_timestamp()-t0)*1000); end;
  t0 := clock_timestamp();
  begin select count(*) into n from leaderboard_v2(); raise notice 'ESITO leaderboard_v2: % righe in % ms', n, round(extract(epoch from clock_timestamp()-t0)*1000);
  exception when others then raise notice 'ESITO leaderboard_v2 ERRORE: %', sqlerrm; end;
  reset role;
end $$;
select pg_get_functiondef('public.season_board_fast'::regproc);
select mt.id, t.id torneo, t.kind, mt.round, oa.name a, mt.score_a, ob.name b, mt.score_b, mt.done,
  to_char(mt.starts_at at time zone 'Europe/Rome','DD/MM HH24:MI') inizio, to_char(mt.ends_at at time zone 'Europe/Rome','DD/MM HH24:MI') fine,
  contest_score(mt.org_a, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_a, contest_score(mt.org_b, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_b
from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a join organizations ob on ob.id = mt.org_b
where mt.ends_at > now() - interval '3 hours' and (oa.name in ('Croce Verde Livorno') or ob.name in ('Croce Verde Livorno') or oa.name ilike 'BOB%' or ob.name ilike 'BOB%')
order by mt.ends_at;
select name, points, vehicles from season_board() order by points desc limit 5;

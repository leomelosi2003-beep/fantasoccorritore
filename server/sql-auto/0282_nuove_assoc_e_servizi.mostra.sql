\pset pager off
\pset format unaligned
select o.name, o.created_at::date creata, (select count(*) from vehicles v where v.org_id = o.id) mezzi,
       (select division from org_divisions d where d.org_id = o.id) serie,
       exists (select 1 from season_board_cache c where c.org_id = o.id) in_classifica_stagione,
       exists (select 1 from leaderboard_v2() l where l.org_id = o.id) in_leaderboard,
       (select count(*) from tournament_entries e join tournaments t on t.id = e.tournament_id where e.org_id = o.id and t.starts_at > now() - interval '1 day') tornei_24h
  from organizations o order by o.created_at desc limit 12;
select p.oid::regprocedure from pg_proc p where p.proname in ('generate_missions_near', 'generate_missions', 'mission_target_for_base');

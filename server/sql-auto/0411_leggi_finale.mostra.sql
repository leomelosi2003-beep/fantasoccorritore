\pset pager off
\pset format unaligned
select mt.id, mt.tournament_id, t.kind, t.status, mt.round, oa.name a, ob.name b, mt.starts_at::text, mt.ends_at::text, mt.done, mt.score_a, mt.score_b,
  contest_score(mt.org_a, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_a, contest_score(mt.org_b, t.kind, mt.starts_at, least(now(), mt.ends_at)) live_b
  from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a left join organizations ob on ob.id = mt.org_b
 where mt.starts_at > now() - interval '3 hours' and ((oa.name ilike 'BOB.E%' and ob.name = 'Croce Rosa Livorno') or (ob.name ilike 'BOB.E%' and oa.name = 'Croce Rosa Livorno'));
\pset tuples_only on
select string_agg(l, E'\n') from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.tournament_tick()'::regprocedure), E'\r', '', 'g'), E'\n') l where l ~* 'contest_score|score_a|score_b';
select '## season_board out: '||array_to_string(p.proargnames, ',')||' modes '||array_to_string(p.proargmodes::text[], ',') from pg_proc p where p.proname = 'season_board' and p.pronamespace = 'public'::regnamespace;
select string_agg(l, E'\n') from regexp_split_to_table(regexp_replace((select string_agg(pg_get_functiondef(p.oid), E'\n') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('my_tournament_status','tournament_board_live','tournament_live')), E'\r', '', 'g'), E'\n') l where l ~* 'contest_score';

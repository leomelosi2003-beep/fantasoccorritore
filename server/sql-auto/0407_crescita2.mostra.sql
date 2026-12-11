\pset pager off
\pset format unaligned
\pset tuples_only on
select string_agg(l, E'\n') from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.leaderboard_v2()'::regprocedure), E'\r', '', 'g'), E'\n') l where l ~* 'growth|wealth|patrimon|snapshot|7 days';
\pset tuples_only off
select x->>'name' nome, x->>'growth_pct' crescita, x->>'wealth' patrimonio, x->>'earnings_7d' incassi_7g
  from (select to_jsonb(t) x from leaderboard_v2() t) q where x->>'name' in ('Croce Verde Livorno','Croce Rosa Livorno') or x->>'name' ilike 'BOB.E%' or (x->>'growth_pct')::numeric > 20 order by (x->>'growth_pct')::numeric desc nulls last;

\pset pager off
\pset format unaligned
\pset tuples_only on
select p.proname||'('||pg_get_function_identity_arguments(p.oid)||') -> '||pg_get_function_result(p.oid) from pg_proc p where p.pronamespace='public'::regnamespace and (p.proname ilike '%season%' or p.proname ilike '%division%' or p.proname ilike '%tournament_board%' or p.proname = 'org_points');
select regexp_replace(pg_get_functiondef('public.season_board(date)'::regprocedure), E'\r', '', 'g');
select regexp_replace(pg_get_functiondef('public.refresh_season_cache()'::regprocedure), E'\r', '', 'g');
select regexp_replace(pg_get_functiondef('public.season_board_fast()'::regprocedure), E'\r', '', 'g');
select regexp_replace(pg_get_functiondef('public.close_season()'::regprocedure), E'\r', '', 'g');
select '##'||table_name||': '||string_agg(column_name||' '||data_type, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name in ('season_awards','alliance_season_awards','season_cache','division_history','tournaments','tournament_entries','tournament_placings','org_daily_stats','ledger') group by table_name;
select '##cron '||jobname||' '||schedule||' '||command from cron.job where jobname ilike '%season%';
select '##awards '||season::text||' '||count(*) from season_awards group by season order by season desc limit 3;

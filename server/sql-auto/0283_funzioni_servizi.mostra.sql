\pset pager off
\pset format unaligned
select pg_get_functiondef('public.generate_missions()'::regprocedure);
select pg_get_functiondef('public.mission_target_for_base(integer)'::regprocedure);
select pg_get_functiondef('public.refresh_season_cache()'::regprocedure);

\pset pager off
\pset format unaligned
\pset tuples_only on
select '##'||table_name||': '||string_agg(column_name||' '||data_type, ', ' order by ordinal_position) from information_schema.columns where table_schema='public' and table_name in ('season_awards','alliance_season_awards','division_history','tournaments','tournament_placings','mission_assignments','org_divisions') group by table_name;
select '##cron '||jobname||' '||schedule||' '||command from cron.job where jobname ilike '%season%';
select '##awards '||season::text||' '||count(*) from season_awards group by season order by season desc limit 3;
select '##fn '||pg_get_function_identity_arguments(p.oid)||' :: '||left(regexp_replace(pg_get_functiondef(p.oid), '\s+', ' ', 'g'), 1500) from pg_proc p where proname in ('close_season','pc_board','pay_season_prizes') and pronamespace='public'::regnamespace;

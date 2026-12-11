\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.refresh_season_cache()'::regprocedure), E'\r', '', 'g');
select '## cols org_adjustments: '||string_agg(column_name, ',') from information_schema.columns where table_name = 'org_adjustments';
select '## cols ledger: '||string_agg(column_name, ',') from information_schema.columns where table_name = 'ledger';
select '## cols season_cache: '||string_agg(column_name, ',') from information_schema.columns where table_name = 'season_cache';

\pset pager off
\pset format unaligned
\pset tuples_only on
select string_agg(l, E'\n') from regexp_split_to_table(regexp_replace((select pg_get_functiondef(p.oid) from pg_proc p where p.pronamespace='public'::regnamespace and pg_get_functiondef(p.oid) ilike '%growth_pct%' and p.proname not ilike '%history%' limit 1), E'\r', '', 'g'), E'\n') l
 where l ~* 'growth|wealth|patrimon|function';
\pset tuples_only off

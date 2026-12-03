\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('buy_fuel','auto_refuel_all','fuel_capacity');

\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('game_tick','run_tick_task','auto_dispatch_all','auto_medical_all');
select '## timeout ruoli: '||string_agg(rolname||'='||coalesce(array_to_string(rolconfig, ';'), ''), ' | ') from pg_roles where rolname in ('authenticated','anon','authenticator','postgres');

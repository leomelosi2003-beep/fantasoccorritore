\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('auto_dispatch','auto_medical') and pg_get_function_identity_arguments(p.oid) = '';
select '#### medical org args: '||string_agg(pg_get_function_identity_arguments(p.oid), ' / ') from pg_proc p where p.proname = 'auto_medical';

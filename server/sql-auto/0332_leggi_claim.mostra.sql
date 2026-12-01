\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.claim_mission_as(uuid,uuid,uuid,uuid[])'::regprocedure), E'\r', '', 'g');
select '#### airlift_fix'||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p where p.proname = 'airlift_fix' and p.pronamespace = 'public'::regnamespace;

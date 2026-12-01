\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.call_helicopter(uuid)'::regprocedure), E'\r', '', 'g');
select '##attivi '||a.status::text||' '||count(*)||' org '||count(distinct a.org_id) from mission_assignments a where a.heli and a.status::text not in ('conclusa','annullata') group by a.status;
select '##orgs heli_until futuri '||count(*) from organizations where heli_until > now();
select '##stati '||string_agg(e.enumlabel, ',') from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'assignment_status';

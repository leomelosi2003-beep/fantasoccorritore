\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('call_helicopter','spawn_maxi_emergency','close_stale_maxi','spawn_maxi_if_due','activate_heli','heli_status');
select '#### claim_mission_as maxi'||E'\n'||string_agg(l, E'\n') from (
  select l from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.claim_mission_as(uuid,uuid,uuid,uuid[],uuid)'::regprocedure), E'\r', '', 'g'), E'\n') with ordinality t(l, n)) x
 where l ~* 'maxi|grande_evento|event_ends|v_hosp|hospital|completes_at|route|return';
select '#### complete maxi'||E'\n'||string_agg(l, E'\n') from (
  select l from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.complete_due_assignments()'::regprocedure), E'\r', '', 'g'), E'\n') t(l)) x
 where l ~* 'maxi|grande_evento|event_id';
select '##attivi heli '||count(*)||' org '||count(distinct a.org_id) from mission_assignments a where a.heli and a.status::text not in ('conclusa','annullata');
select '##orgs heli_until futuri '||count(*) from organizations where heli_until > now();
select '##stati '||string_agg(e.enumlabel, ',') from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'assignment_status';
select '##maxi aperte '||count(*) from missions where category = 'grande_evento' and event_id is null and status in ('aperta','completa','in_corso');
select '##cols missions '||string_agg(column_name, ',') from information_schema.columns where table_name = 'missions';
select '##cols assign '||string_agg(column_name, ',') from information_schema.columns where table_name = 'mission_assignments';

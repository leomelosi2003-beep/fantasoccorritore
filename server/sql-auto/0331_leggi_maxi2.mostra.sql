\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'||E'\n'||string_agg(l.l, E'\n' order by l.n)
  from pg_proc p, regexp_split_to_table(regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g'), E'\n') with ordinality l(l, n)
 where p.pronamespace = 'public'::regnamespace and p.proname in ('claim_mission_as','complete_due_assignments','resolve_races')
   and (l.l ~* 'maxi|grande_evento|event_id|event_ends|is_maxi|v_maxi' or l.n < 12)
 group by p.proname, p.oid;
select '##attivi heli '||count(*)||' org '||count(distinct a.org_id) from mission_assignments a where a.heli and a.status::text in ('in_viaggio','sul_posto');
select '##maxi aperte '||count(*) from missions where category = 'grande_evento' and event_id is null and status in ('aperta','completa','in_corso');
select '##cols missions '||string_agg(column_name, ',') from information_schema.columns where table_name = 'missions' and table_schema = 'public';
select '##cols assign '||string_agg(column_name, ',') from information_schema.columns where table_name = 'mission_assignments' and table_schema = 'public';

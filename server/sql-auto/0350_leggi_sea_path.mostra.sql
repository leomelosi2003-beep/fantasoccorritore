\pset pager off
\pset format unaligned
\pset tuples_only on
select '#### '||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')'||E'\n'||regexp_replace(pg_get_functiondef(p.oid), E'\r', '', 'g') from pg_proc p
 where p.pronamespace = 'public'::regnamespace and p.proname in ('sea_path','nearest_port','boat_port','sea_route','sea_leg');
select '#### boat lines'||E'\n'||string_agg(l, E'\n' order by n) from regexp_split_to_table(regexp_replace(pg_get_functiondef('public.claim_mission_as(uuid,uuid,uuid,uuid[])'::regprocedure), E'\r', '', 'g'), E'\n') with ordinality t(l, n)
 where l ~* 'boat|port|sea_|mare';
select '## waypoints sample '||string_agg(id::text||':'||round(st_y(location::geometry)::numeric,2)||','||round(st_x(location::geometry)::numeric,2), ' ') from (select * from sea_waypoints limit 40) w;
select '## cols waypoints: '||string_agg(column_name||' '||data_type, ',') from information_schema.columns where table_name = 'sea_waypoints';

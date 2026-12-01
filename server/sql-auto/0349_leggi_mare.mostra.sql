\pset pager off
\pset format unaligned
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.generate_sea_missions()'::regprocedure), E'\r', '', 'g');
select '## barche per zona: '||string_agg(x, ' | ') from (select b.name||' ('||o.name||') '||round(st_y(b.location::geometry)::numeric,2)||','||round(st_x(b.location::geometry)::numeric,2)||' barche '||count(*) x
  from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id join organizations o on o.id = v.org_id where vm.boat group by b.id, b.name, o.name, b.location) q;
select '## porti '||count(*)||' sea_spots '||(select count(*) from sea_spots)||' waypoints '||(select count(*) from sea_waypoints) from ports;
select '## mare aperti '||count(*) from missions where category = 'mare' and status = 'aperta' and expires_at > now();
select '## cols sea_spots: '||string_agg(column_name, ',') from information_schema.columns where table_name = 'sea_spots';
select '## cols ports: '||string_agg(column_name, ',') from information_schema.columns where table_name = 'ports';

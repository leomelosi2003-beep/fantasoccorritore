\pset pager off
\pset format unaligned
select m.title, m.status, m.created_at::text, m.event_ends_at::text, w.severity, round(w.intensity::numeric, 1) intensita,
  (select count(*) from mission_assignments a where a.mission_id = m.id and a.status in ('in_viaggio','sul_posto')) mezzi,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id where vm.aib and st_dwithin(b.location, m.location, 50000)) aib_entro_50km
  from wildfires w join missions m on m.id = w.mission_id order by m.created_at desc limit 12;
\pset tuples_only on
select regexp_replace(pg_get_functiondef('public.spread_wildfires()'::regprocedure), E'\r', '', 'g');
select regexp_replace(pg_get_functiondef('public.tick_wildfires()'::regprocedure), E'\r', '', 'g');

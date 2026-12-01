\pset pager off
\pset format unaligned
select b.name, b.id, round(st_y(b.location::geometry)::numeric,3) lat, round(st_x(b.location::geometry)::numeric,3) lng, b.built_at::date,
  (select string_agg(v.status::text||':'||c, ',') from (select status, count(*) c from vehicles v where v.base_id = b.id group by status) v) mezzi,
  (select string_agg(distinct vm.name, ',') from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id) modelli,
  (select string_agg(distinct (case when v.converted_ordinaria then 'ord' when v.use_both then 'entrambi' when v.long_emergency then 'lungo_em' else 'em' end), ',') from vehicles v where v.base_id = b.id) uso,
  coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni,
  b.id = any(o.auto_base_ids) aperta_ora,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000)) servizi_20km,
  (select count(*) from missions m where m.created_at > now() - interval '1 hour' and st_dwithin(m.location, b.location, 20000)) nati_1h,
  (select count(*) from hospitals h where st_dwithin(h.location, b.location, 40000)) osp_40km,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '6 hours') invii_6h,
  island_of(b.location) isola
from bases b join organizations o on o.id = b.org_id
where o.name ilike 'BOB%' and (b.name ilike '%barcel%' or b.name ilike '%sicil%' or b.name ilike '%messina%' or b.built_at > now() - interval '2 days');
select column_name from information_schema.columns where table_name = 'vehicles' and column_name ilike '%use%';

\pset pager off
\pset format unaligned
with o as (select id, auto_base_ids from organizations where name ilike 'BOB.EMERGENCY%' limit 1)
select b.name, round(st_y(b.location::geometry)::numeric,2) lat, round(st_x(b.location::geometry)::numeric,2) lng, b.built_at::date,
  (select string_agg(v.status::text||':'||c, ',') from (select status, count(*) c from vehicles v where v.base_id = b.id group by status) v) stati,
  (select shifts from auto_shifts s where s.base_id = b.id) turni,
  b.id = any((select auto_base_ids from o)) aperta_ora,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and m.category::text <> 'mare' and st_dwithin(m.location, b.location, 20000)) servizi_20km,
  (select count(*) from missions m where m.created_at > now() - interval '1 hour' and st_dwithin(m.location, b.location, 20000)) nati_1h,
  (select count(*) from hospitals h where st_dwithin(h.location, b.location, 40000)) osp_40km,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '6 hours') invii_6h,
  (select count(*) from bases b2 where st_dwithin(b2.location, b.location, 8000)) sedi_8km,
  island_of(b.location) isola
from bases b where b.org_id = (select id from o) and b.name ilike '%barcell%';

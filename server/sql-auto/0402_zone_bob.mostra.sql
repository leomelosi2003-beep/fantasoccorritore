\pset pager off
\pset format unaligned
with bob as (select id from organizations where name ilike 'BOB.EMERGENCY%'), cvl as (select id from organizations where name = 'Croce Verde Livorno')
select b.name, round(st_y(b.location::geometry)::numeric, 4) lat, round(st_x(b.location::geometry)::numeric, 4) lng,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '24 hours') invii_24h,
  (select round(min(st_distance(c.location, b.location)) / 1000) from bases c where c.org_id = (select id from cvl)) km_mia_sede,
  (select count(*) from missions m where m.created_at > now() - interval '24 hours' and st_dwithin(m.location, b.location, 8000)) servizi_8km_24h,
  (select count(distinct x.org_id) from bases x where st_dwithin(x.location, b.location, 8000)) assoc_vicine
from bases b where b.org_id = (select id from bob) order by invii_24h desc limit 12;
select 'cap default/min/max', min(vehicle_capacity), max(vehicle_capacity) from bases where org_id = (select id from organizations where name = 'Croce Verde Livorno');
select p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('rent_base','build_base','upgrade_base','base_upgrade_cost','base_buy_cost','my_base_prices');
select my_base_prices from (select set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true)) x, my_base_prices();

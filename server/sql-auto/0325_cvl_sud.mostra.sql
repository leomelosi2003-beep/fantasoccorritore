\pset pager off
\pset format unaligned
with o as (select id, funds from organizations where name = 'Croce Verde Livorno')
select b.id, b.name, round(st_y(b.location::geometry)::numeric,2) lat, round(st_x(b.location::geometry)::numeric,2) lng, b.vehicle_capacity cap,
  (select count(*) from vehicles v left join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id and not coalesce(vm.boat,false)) usati
from bases b where b.org_id = (select id from o) and st_y(b.location::geometry) < 42.4 order by lat;
select 'fondi', funds from organizations where name = 'Croce Verde Livorno';
select id, name, base_cost, is_active from vehicle_models where name ilike '%sprint%';
select id, name, cost, reliability, durability from builders where is_active order by cost desc;
select column_name from information_schema.columns where table_name = 'ledger' order by ordinal_position;
select * from ledger where org_id = (select id from organizations where name = 'Croce Verde Livorno') and created_at > now() - interval '3 hours' order by created_at desc limit 15;

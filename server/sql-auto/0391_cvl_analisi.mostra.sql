\pset pager off
\pset format unaligned
select 'org', funds, reputation, auto_enabled, array_to_string(auto_codes, ','), auto_steal_red, auto_max_km, auto_reserve, auto_refill, fuel_stock, cardinality(auto_base_ids)
  from organizations where name = 'Croce Verde Livorno';
with o as (select id from organizations where name = 'Croce Verde Livorno')
select b.name, b.vehicle_capacity cap, coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni,
  (select count(*) from vehicles v where v.base_id = b.id) mezzi,
  (select count(*) from vehicles v where v.base_id = b.id and v.status = 'disponibile') fermi,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '24 hours') invii_24h,
  (select count(*) from missions m where m.created_at > now() - interval '24 hours' and st_dwithin(m.location, b.location, 15000) and m.category::text not in ('mare','grande_evento')) servizi_zona_24h,
  (select count(distinct a2.org_id) from mission_assignments a2 join missions m2 on m2.id = a2.mission_id where a2.assigned_at > now() - interval '24 hours' and st_dwithin(m2.location, b.location, 15000)) concorrenti
from bases b where b.org_id = (select id from o) order by invii_24h desc;
with o as (select id from organizations where name = 'Croce Verde Livorno')
select coalesce(ci.role_override, vo.role)::text ruolo, vo.avanzato, count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
 where ci.org_id = (select id from o) and (ci.expires_at is null or ci.expires_at > now()) group by 1,2 order by 1;
select name, rank, points from season_board_fast() order by points desc limit 5;

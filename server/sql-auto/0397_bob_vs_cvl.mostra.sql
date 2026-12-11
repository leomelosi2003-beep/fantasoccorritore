\pset pager off
\pset format unaligned
with o as (select id, name from organizations where name ilike 'BOB.EMERGENCY%' or name = 'Croce Verde Livorno'),
a as (select a.org_id, a.status, a.reward_funds, m.code::text code, m.category::text cat, a.assigned_at, a.arrives_at, a.auto, a.vehicle_id, a.distance_km
        from mission_assignments a join missions m on m.id = a.mission_id where a.org_id in (select id from o) and a.assigned_at > now() - interval '24 hours')
select o.name,
  count(*) invii, count(*) filter (where status = 'conclusa') conclusi, count(*) filter (where status = 'annullata') persi_o_annullati,
  count(*) filter (where code = 'rosso' and status = 'conclusa') rossi, count(*) filter (where code = 'giallo' and status = 'conclusa') gialli,
  count(*) filter (where code = 'verde' and cat <> 'ordinario' and status = 'conclusa') verdi,
  round(avg(extract(epoch from arrives_at - assigned_at) / 60) filter (where code = 'rosso'), 1) min_arrivo_rossi,
  round(avg(distance_km), 1) km_medi, count(*) filter (where not auto) a_mano,
  (select count(*) from vehicles v where v.org_id = o.id) mezzi, (select count(*) from bases b where b.org_id = o.id) sedi,
  (select count(*) from auto_shifts s where s.org_id = o.id and s.shifts = 15) h24,
  (select auto_steal_red::text || ' ' || auto_max_km from organizations where id = o.id) corsa_km,
  (select round(avg(v.speed_level), 2) from vehicles v where v.org_id = o.id) liv_velocita,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and vm.automedica) automediche,
  (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o.id and vo.rarity in ('epic','leggendaria','legendary','epica')) carte_rare
from o join a on a.org_id = o.id group by o.id, o.name;
select o.name, round(sum(a.reward_funds)) incassato_24h from mission_assignments a join organizations o on o.id = a.org_id
 where (o.name ilike 'BOB.EMERGENCY%' or o.name = 'Croce Verde Livorno') and a.status = 'conclusa' and a.completed_at > now() - interval '24 hours' group by 1;
select name, points from season_board_fast() where name ilike 'BOB%' or name = 'Croce Verde Livorno';

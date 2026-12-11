\pset pager off
\pset format unaligned
select o.name, to_jsonb(s) - 'org_id' - 'logo_url' from season_board_fast() s join organizations o on o.id = s.org_id
 where o.name in ('Croce Verde Livorno','Croce Rosa Livorno') or o.name ilike 'BOB.E%';
select o.name, count(*) obiettivi_dicembre from objective_claims c join organizations o on o.id = c.org_id
 where c.claimed_at >= '2026-12-01' and (o.name in ('Croce Verde Livorno','Croce Rosa Livorno') or o.name ilike 'BOB.E%') group by 1;
select o.name, (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and vm.aib) aib,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and vm.maxi) mezzi_maxi,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and vm.boat) barche,
  (select count(*) from mission_assignments a join missions m on m.id = a.mission_id where a.org_id = o.id and a.status = 'conclusa' and a.completed_at >= '2026-12-01'
      and m.category = 'grande_evento' and m.event_id is null) maxi_incendi_pc_dicembre
 from organizations o where o.name in ('Croce Verde Livorno','Croce Rosa Livorno') or o.name ilike 'BOB.E%';

-- 0437: modelli ordinari, costruttori, posti liberi nelle sedi di Croce Verde
select id, name, base_cost, ordinaria from vehicle_models where ordinaria order by base_cost;
select v.model_id, v.builder_id, count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where vm.ordinaria group by 1,2 order by 3 desc limit 5;
select count(*) sedi, sum(greatest(0, b.vehicle_capacity - (select count(*) from vehicles v where v.base_id = b.id))) posti_liberi,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and (vm.ordinaria or v.converted_ordinaria)) ordinarie_cvl,
  o.funds::bigint
from bases b join organizations o on o.id = b.org_id where o.name = 'Croce Verde Livorno' group by o.id, o.funds;
select o.name, count(*) ordinarie from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id
 where vm.ordinaria or v.converted_ordinaria group by 1 order by 2 desc limit 4;
select t.kind, count(*) partite, count(*) filter (where mt.winner_org = o.id) vinte from tournament_matches mt join tournaments t on t.id = mt.tournament_id
 join organizations o on o.name = 'Croce Verde Livorno' where (mt.org_a = o.id or mt.org_b = o.id) and mt.done and mt.ends_at > now() - interval '7 days' group by 1;

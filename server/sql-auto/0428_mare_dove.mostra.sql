-- 0428: dove sono i servizi in mare rispetto alle barche
select m.title, m.status, to_char(m.created_at at time zone 'Europe/Rome','HH24:MI') creato, to_char(m.expires_at at time zone 'Europe/Rome','HH24:MI') scade,
  (select round(min(st_distance(coalesce(v.moor_location, b.location), m.location))/1000) from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id
    join organizations o on o.id = v.org_id where vm.boat and o.name = 'Croce Verde Livorno') km_barca_cvl,
  (select round(min(st_distance(coalesce(v.moor_location, b.location), m.location))/1000) from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id where vm.boat) km_barca_tutti
from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now();
select o.name, count(*) barche, count(*) filter (where v.status = 'disponibile') libere from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id where vm.boat group by o.name order by 2 desc limit 8;
select count(*) fatti_3gg from mission_assignments a join missions m on m.id = a.mission_id where m.category = 'mare' and a.assigned_at > now() - interval '3 days';

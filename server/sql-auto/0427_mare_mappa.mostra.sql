-- 0427: i servizi in mare compaiono nella mappa di Croce Verde? quanto sono lontani dalle sue barche?
select pg_get_viewdef('public.missions_map'::regclass) ~* 'mare' filtra_mare, length(pg_get_viewdef('public.missions_map'::regclass)) lung;
do $$ declare n int; m int; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from missions_map where category = 'mare';
  select count(*) into m from missions_map;
  raise notice 'ESITO mappa CVL: % servizi, di cui in mare %', m, n;
  reset role;
end $$;
select m.title, left(coalesce(m.zone, ''), 30) zona, m.status, to_char(m.created_at at time zone 'Europe/Rome','HH24:MI') creato, to_char(m.expires_at at time zone 'Europe/Rome','HH24:MI') scade,
  (select round(min(st_distance(coalesce(v.moor_location, b.location), m.location))/1000) from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id
    join organizations o on o.id = v.org_id where vm.boat and o.name = 'Croce Verde Livorno') km_barca_cvl,
  (select round(min(st_distance(coalesce(v.moor_location, b.location), m.location))/1000) from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id where vm.boat) km_barca_tutti
from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now();
select o.name, count(*) barche, count(*) filter (where v.status = 'disponibile') libere from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id where vm.boat group by o.name order by 2 desc limit 8;
select count(*) fatti_3gg from mission_assignments a join missions m on m.id = a.mission_id where m.category = 'mare' and a.assigned_at > now() - interval '3 days';

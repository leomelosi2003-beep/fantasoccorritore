-- 0466: come fa BOB a fare così tanti verdi? definizione del punteggio e dettaglio delle ultime 24 ore
select pg_get_functiondef('public.contest_score_raw'::regproc);
with x as (
  select o.name org, m.code::text code, m.category::text cat, coalesce(m.transport::text,'-') tr, vm.name modello,
         a.status::text st, extract(epoch from a.completes_at - a.assigned_at)/60 durata_min, a.auto, a.mission_id
  from mission_assignments a join missions m on m.id = a.mission_id join organizations o on o.id = a.org_id
  join vehicles v on v.id = a.vehicle_id join vehicle_models vm on vm.id = v.model_id
  where a.assigned_at > now() - interval '24 hours' and m.code = 'verde' and (o.name ilike 'BOB%' or o.name = 'Croce Verde Livorno'))
select org, cat, tr, st, count(*) n, count(distinct mission_id) servizi, round(avg(durata_min)::numeric,1) durata_media, round(min(durata_min)::numeric,1) durata_min,
       sum(case when auto then 1 else 0 end) auto
from x group by 1,2,3,4 order by 1, 5 desc;
select o.name, vm.name modello, count(*) from mission_assignments a join missions m on m.id = a.mission_id join organizations o on o.id = a.org_id
  join vehicles v on v.id = a.vehicle_id join vehicle_models vm on vm.id = v.model_id
 where a.assigned_at > now() - interval '24 hours' and m.code = 'verde' and (o.name ilike 'BOB%' or o.name = 'Croce Verde Livorno') and a.status::text <> 'annullata'
 group by 1,2 order by 1,3 desc;
select mt.id, t.kind, oa.name a, mt.score_a, ob.name b, mt.score_b, mt.done, to_char(mt.starts_at at time zone 'Europe/Rome','DD/MM HH24:MI') inizio, to_char(mt.ends_at at time zone 'Europe/Rome','DD/MM HH24:MI') fine
 from tournament_matches mt join tournaments t on t.id = mt.tournament_id join organizations oa on oa.id = mt.org_a join organizations ob on ob.id = mt.org_b
 where t.kind = 'verdi' and mt.ends_at > now() - interval '2 days' and (oa.name ilike 'BOB%' or ob.name ilike 'BOB%' or oa.name = 'Croce Verde Livorno' or ob.name = 'Croce Verde Livorno') order by mt.ends_at desc limit 8;

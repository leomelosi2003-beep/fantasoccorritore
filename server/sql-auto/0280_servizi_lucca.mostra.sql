\pset pager off
\pset format unaligned
with c(nome, p) as (values ('Lucca', st_setsrid(st_makepoint(10.5027, 43.8429), 4326)::geography), ('Pisa', st_setsrid(st_makepoint(10.4017, 43.7228), 4326)::geography))
select c.nome,
  (select count(*) from bases b where st_dwithin(b.location, c.p, 10000)) sedi_10km,
  (select count(*) from missions m where m.status in ('aperta','completa','in_corso') and st_dwithin(m.location, c.p, 10000)) servizi_aperti_10km,
  (select count(*) from missions m where m.created_at > now() - interval '24 hours' and st_dwithin(m.location, c.p, 10000)) servizi_24h_10km,
  (select count(*) from mission_spots s where st_dwithin(s.location, c.p, 10000)) spots_liv,
  (select count(*) from mission_spots_toscana s where st_dwithin(s.location, c.p, 10000)) spots_tosc,
  (select count(*) from italy_spots s where st_dwithin(s.location, c.p, 10000)) spots_ita
from c;
select pg_get_functiondef('public.generate_missions_near(uuid, integer)'::regprocedure);

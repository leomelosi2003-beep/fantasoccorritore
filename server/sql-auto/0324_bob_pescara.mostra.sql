\pset pager off
\pset format unaligned
with o as (select id from organizations where name ilike 'BOB.EMERGENCY%' limit 1)
select b.name, b.built_at::date, b.is_headquarters hq,
  (select count(*) from vehicles v where v.base_id = b.id) mezzi,
  (select string_agg(v.status::text||':'||c, ',') from (select status, count(*) c from vehicles v where v.base_id = b.id group by status) v) stati,
  (select shifts from auto_shifts s where s.base_id = b.id) turni,
  exists (select 1 from organizations oo where oo.id = b.org_id and b.id = any(oo.auto_base_ids)) in_auto,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000)) servizi_20km,
  (select count(*) from hospitals h where st_dwithin(h.location, b.location, 40000)) osp_40km,
  0 x
from bases b where b.org_id = (select id from o) and (b.name ilike '%pescara%' or b.built_at > now() - interval '2 days' or b.name ilike 'Sede 45')
order by b.built_at;
select column_name from information_schema.columns where table_name = 'volunteer_cards' and column_name ilike '%base%';

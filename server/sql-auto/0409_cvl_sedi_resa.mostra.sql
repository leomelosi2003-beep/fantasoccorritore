\pset pager off
\pset format unaligned
with o as (select id from organizations where name = 'Croce Verde Livorno'),
v as (select base_id, count(*) n from vehicles where org_id = (select id from o) group by 1),
a as (select base_id, count(*) n from mission_assignments where org_id = (select id from o) and assigned_at > now() - interval '24 hours' group by 1)
select b.name, v.n mezzi, coalesce(a.n, 0) invii_24h, round(coalesce(a.n, 0)::numeric / v.n, 1) per_mezzo, coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni
  from bases b join v on v.base_id = b.id left join a on a.base_id = b.id where b.org_id = (select id from o) order by per_mezzo asc limit 25;
begin;
select set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
set local role authenticated;
select jsonb_pretty(my_objectives()) obiettivi;
rollback;

\pset pager off
\pset format unaligned
select o.name, array_to_string(o.auto_codes, ',') codici, m.code::text, m.category::text, count(*) n, count(*) filter (where a.auto) auto
  from mission_assignments a join missions m on m.id = a.mission_id join organizations o on o.id = a.org_id
 where (o.name ilike 'BOB%' or o.name ilike 'Croce Rosa Livorno%') and a.assigned_at between '2026-12-02 13:30+00' and '2026-12-02 15:00+00'
 group by 1,2,3,4 order by 1, 5 desc;
select o.name, to_char(date_trunc('hour', a.assigned_at), 'DD HH24') ora, count(*) filter (where m.code = 'verde' and m.category <> 'ordinario') verdi, count(*) tot
  from mission_assignments a join missions m on m.id = a.mission_id join organizations o on o.id = a.org_id
 where (o.name ilike 'BOB%' or o.name ilike 'Croce Rosa Livorno%') and a.assigned_at > now() - interval '30 hours' group by 1,2 order by 1,2;

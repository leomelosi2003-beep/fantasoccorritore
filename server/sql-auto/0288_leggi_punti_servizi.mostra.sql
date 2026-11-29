\pset pager off
\pset format unaligned
select pg_get_functiondef(p.oid) from pg_proc p where p.proname in ('generate_missions_near') and p.pronamespace = 'public'::regnamespace;
select 'spots', (select count(*) from mission_spots), (select count(*) from mission_spots_toscana), (select count(*) from italy_spots);
select table_name from information_schema.tables where table_schema='public' and (table_name ilike '%land%' or table_name ilike '%coast%' or table_name ilike '%sea%' or table_name ilike '%spot%' or table_name ilike '%comuni%' or table_name ilike '%water%');
select 'aperti_terra', count(*),
  count(*) filter (where not exists (select 1 from mission_spots s where st_dwithin(s.location, m.location, 1500))
                     and not exists (select 1 from mission_spots_toscana s where st_dwithin(s.location, m.location, 1500))
                     and not exists (select 1 from italy_spots s where st_dwithin(s.location, m.location, 1500))) lontani_1500
  from missions m where status in ('aperta','completa','in_corso') and coalesce(m.category::text,'') <> 'mare' and coalesce(m.transport,'') <> 'mare';

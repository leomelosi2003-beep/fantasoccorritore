\pset pager off
\pset format unaligned
select column_name, data_type from information_schema.columns where table_name = 'maxi_patients' and table_schema = 'public';
select count(*), count(distinct mission_id) from maxi_patients;
select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and pg_get_functiondef(p.oid) ilike '%maxi_patients%';

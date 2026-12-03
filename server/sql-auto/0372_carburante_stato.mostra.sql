\pset pager off
\pset format unaligned
select o.name, o.funds, o.fuel_stock, o.auto_refill,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and not coalesce(vm.electric,false) and not vm.boat) termici,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = o.id and not coalesce(vm.electric,false) and not vm.boat and v.fuel_liters < vm.tank_liters * 0.15) riserva
 from organizations o where exists (select 1 from vehicles v where v.org_id = o.id) order by riserva desc limit 25;
select p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname ilike '%fuel%' or p.proname ilike '%refuel%' or p.proname ilike '%cistern%');
select column_name from information_schema.columns where table_name = 'organizations' and (column_name ilike '%fuel%' or column_name ilike '%tank%' or column_name ilike '%cistern%');

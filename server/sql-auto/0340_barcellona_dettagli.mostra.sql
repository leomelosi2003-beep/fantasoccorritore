\pset pager off
\pset format unaligned
select v.call_sign, v.status, vm.name, vm.maxi, vm.ordinaria, v.converted_ordinaria, v.long_emergency, v.use_both, v.issue_open, v.service_km, v.certification,
  array_to_string(vehicle_provides(v.equipment), ',') provides
  from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
select m.category, m.code, m.transport, array_to_string(m.requires, ',') requires, m.min_certification, m.required_roles, round(st_distance(m.location, b.location)/1000) km
  from missions m, bases b where b.id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000);
select a.assigned_at::text, a.auto, a.status from mission_assignments a where a.base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' order by a.assigned_at desc limit 5;
select column_name from information_schema.columns where table_name = 'card_inventory' and column_name ilike '%base%';
select column_name from information_schema.columns where table_name = 'vehicles' and table_schema='public' and (column_name ilike '%fuel%' or column_name ilike '%tank%' or column_name ilike '%charge%' or column_name ilike '%batt%');

\pset pager off
\pset format unaligned
select to_char(date_trunc('day', a.assigned_at), 'MM-DD') giorno, count(*) invii_automedica, count(*) filter (where a.status = 'conclusa') conclusi,
  count(*) filter (where a.status = 'annullata') annullati
  from mission_assignments a join organizations o on o.id = a.org_id
 where o.name = 'Croce Verde Livorno' and a.automedica and not exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.id = a.vehicle_id and vm.boat)
   and a.assigned_at > now() - interval '12 days' group by 1 order by 1;
select (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id where o.name = 'Croce Verde Livorno' and vm.automedica) automediche,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id where o.name = 'Croce Verde Livorno' and vm.automedica and v.status = 'disponibile') ferme,
  (select count(*) from vehicles v join vehicle_models vm on vm.id = v.model_id join organizations o on o.id = v.org_id where o.name = 'Croce Verde Livorno' and vm.automedica and v.status = 'disponibile' and v.base_id = any(o.auto_base_ids)) ferme_in_sedi_aperte,
  (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id join organizations o on o.id = ci.org_id where o.name = 'Croce Verde Livorno' and coalesce(ci.role_override, vo.role) = 'medico' and ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now())) medici_pronti,
  (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id join organizations o on o.id = ci.org_id where o.name = 'Croce Verde Livorno' and coalesce(ci.role_override, vo.role) = 'medico') medici_tot;
select round(avg(ms)) ms, max(ms), count(*) from tick_log where task = 'medical' and at > now() - interval '3 hours';

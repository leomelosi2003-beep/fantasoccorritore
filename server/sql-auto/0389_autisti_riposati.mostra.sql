\pset pager off
\pset format unaligned
select o.name,
  (select count(*) from vehicles v where v.org_id = o.id and v.status = 'disponibile' and v.base_id = any(o.auto_base_ids)) mezzi_fermi_sedi_aperte,
  count(*) filter (where ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now()) and (ci.training_until is null or ci.training_until <= now()) and coalesce(ci.role_override, vo.role) = 'autista') autisti_pronti,
  count(*) filter (where ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now()) and role_rank(coalesce(ci.role_override, vo.role)) >= 1) socc_pronti,
  count(*) filter (where ci.state = 'riposo' and ci.rest_until <= now()) riposo_scaduto,
  count(*) filter (where ci.state = 'attiva' and ci.rest_until > now()) attiva_ma_riposo,
  count(*) filter (where ci.state = 'in_servizio' and not exists (select 1 from mission_assignments a where ci.id = any(a.card_ids) and a.status in ('in_viaggio','sul_posto'))) servizio_bloccati,
  count(*) filter (where ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now()) and coalesce(ci.role_override, vo.role) = 'autista' and current_energy(ci.id) < 30) autisti_pronti_stanchi
from organizations o join card_inventory ci on ci.org_id = o.id join volunteers vo on vo.id = ci.volunteer_id
where (ci.expires_at is null or ci.expires_at > now()) and o.auto_enabled
group by o.id order by 2 desc limit 12;
select column_name from information_schema.columns where table_name = 'mission_assignments' and column_name ilike '%card%';

\pset pager off
\pset format unaligned
select o.name, (select count(*) from vehicles v where v.org_id = o.id) mezzi,
  (select count(*) from vehicles v where v.org_id = o.id and v.status = 'disponibile') fermi,
  count(*) carte,
  count(*) filter (where ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now())) pronte,
  count(*) filter (where ci.state = 'attiva' and (ci.rest_until is null or ci.rest_until <= now()) and coalesce(ci.role_override, vo.role) = 'autista') autisti_pronti,
  count(*) filter (where ci.state = 'in_servizio') in_servizio, count(*) filter (where ci.state = 'riposo') a_riposo,
  count(*) filter (where coalesce(ci.role_override, vo.role) = 'autista') autisti_tot, o.auto_refill
from organizations o join card_inventory ci on ci.org_id = o.id join volunteers vo on vo.id = ci.volunteer_id
where (ci.expires_at is null or ci.expires_at > now())
group by o.id, o.name, o.auto_refill order by mezzi desc limit 12;

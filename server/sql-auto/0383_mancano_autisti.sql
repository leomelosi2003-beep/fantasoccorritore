-- 0383: avviso "mancano N autisti per far uscire tutte le ambulanze"
create or replace function public.my_crew_shortage() returns jsonb
language sql stable security definer set search_path = public as $$
  with me as (select my_org_id() id),
  veh as (select count(*) n from vehicles v join vehicle_models vm on vm.id = v.model_id, me
           where v.org_id = me.id and not coalesce(vm.boat, false) and not coalesce(v.km_retired, false) and v.status <> 'venduto'),
  cards as (select coalesce(ci.role_override, vo.role) r from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id, me
             where ci.org_id = me.id and (ci.expires_at is null or ci.expires_at > now()) and ci.state::text in ('attiva', 'in_servizio', 'riposo'))
  select jsonb_build_object(
    'vehicles', (select n from veh),
    'drivers', (select count(*) from cards where r = 'autista'),
    'rescuers', (select count(*) from cards where role_rank(r) >= 1),
    'missing_drivers', greatest(0, (select n from veh) - (select count(*) from cards where r = 'autista')),
    'missing_rescuers', greatest(0, (select n from veh) - (select count(*) from cards where role_rank(r) >= 1)))
$$;
grant execute on function public.my_crew_shortage() to authenticated;
do $$ begin raise notice 'ESITO prova: %', (select count(*) from organizations); end $$;

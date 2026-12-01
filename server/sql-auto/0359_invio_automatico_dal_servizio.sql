-- 0359: invio automatico riscritto "dal servizio al mezzo": invece di provare ogni mezzo libero su tutti i servizi vicini,
--       si prendono i servizi vicini e per ognuno il mezzo libero adatto più vicino. Stesse regole (codici, raggio 20 km, isole,
--       elettrici, uso del mezzo, corse sui rossi, equipaggi). Il vecchio resta come auto_dispatch_org_old per sicurezza.
do $$ declare src text; begin
  src := replace(pg_get_functiondef('public.auto_dispatch_org(uuid)'::regprocedure), E'\r\n', E'\n');
  execute replace(src, 'FUNCTION public.auto_dispatch_org(', 'FUNCTION public.auto_dispatch_org_old(');
end $$;
revoke execute on function public.auto_dispatch_org_old(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.auto_dispatch_org(p_only uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
 SET plan_cache_mode TO 'force_custom_plan'
AS $function$
declare
  o record; v record; m record; c record; crew uuid[]; a mission_assignments;
  need_drv int; need_adv int; need_base int; adv_drv int; picked int; extra int;
  failed_keys text[]; fkey text; at_base boolean; cm record;
  free_cnt int; v_mid uuid; n int := 0; got boolean; drivers int; cost int; v_rid uuid; free_v int; need_d int; need_r int; resc int;
begin
  perform set_config('app.in_auto', '1', true);
  create temp table if not exists _auto_free (
    rid uuid, id uuid, model_id uuid, base_id uuid, bloc geography, vpos geography, certification certification,
    equipment text[], provides text[], transfer_only boolean, transport_only boolean, electric boolean, range_left numeric, sf numeric, used boolean default false
  ) on commit drop;

  for o in select * from organizations where auto_enabled and cardinality(auto_codes) > 0 and cardinality(auto_base_ids) > 0 and auto_paid_until > now() and (p_only is null or id = p_only) loop
    -- una sola elaborazione per associazione alla volta (evita blocchi e doppioni)
    continue when not pg_try_advisory_xact_lock(hashtext('auto_dispatch'), hashtext(o.id::text));


    -- officina automatica per le ambulanze troppo usurate, ferme in sede
    for v in select vv.* from vehicles vv
              where vv.org_id = o.id and vv.status = 'disponibile' and vv.wear >= 80 and vehicle_borrower(vv.id) is null and vv.base_id = any(o.auto_base_ids)
                and not exists (select 1 from mission_assignments x where x.vehicle_id = vv.id
                                  and coalesce((x.route->-1->>'t')::timestamptz, x.completes_at) > now())
    loop
      cost := round(v.wear * v.value_score * 2);
      perform set_config('app.money_reason', 'Officina (automatica)', true);
      update organizations set funds = funds - cost where id = o.id and funds >= cost;
      if found then
        update vehicles set status = 'manutenzione', maintenance_until = now() + make_interval(mins => greatest(2, round(v.wear * 0.12))::int) where id = v.id;
      end if;
    end loop;

    -- revisione automatica ogni 15.000 km (mezzi fermi in sede)
    for v in select vv.* from vehicles vv
              where vv.org_id = o.id and vv.status = 'disponibile' and vv.odometer_km - vv.service_km >= service_interval_km()
                and vehicle_borrower(vv.id) is null
                and not exists (select 1 from mission_assignments x where x.vehicle_id = vv.id
                                  and coalesce((x.route->-1->>'t')::timestamptz, x.completes_at) > now())
    loop
      perform service_vehicle_do(v.id, o.id, 'Revisione (automatica)');
    end loop;
    -- riparazione automatica dei guasti (mezzi fermi in sede)
    for v in select vv.* from vehicles vv
              where vv.org_id = o.id and vv.status = 'disponibile' and vv.issue_open and vehicle_borrower(vv.id) is null
    loop
      perform repair_vehicle_do(v.id, o.id, 'Riparazione (automatica)');
    end loop;
    perform set_config('app.money_reason', '', true);
    -- senza autisti liberi è inutile cercare
    select count(*) into drivers from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
     where ci.org_id = o.id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista'
       and (ci.rest_until is null or ci.rest_until <= now()) and (ci.expires_at is null or ci.expires_at > now())
       and (ci.training_until is null or ci.training_until <= now());
    -- ricarica automatica a pagamento: un equipaggio per ogni ambulanza libera
    if o.auto_refill then
      select count(*) into free_v from vehicles vv
       where vv.org_id = o.id and vv.status = 'disponibile' and vv.wear < 80 and vv.odometer_km - vv.service_km < service_interval_km() and not vv.issue_open and (vv.fuel_liters >= 5 or ((select coalesce(vm_e.electric, false) from vehicle_models vm_e where vm_e.id = vv.model_id) and coalesce(vv.battery_pct, 100) >= 5)) and vehicle_borrower(vv.id) is null and vv.base_id = any(o.auto_base_ids);
      select count(*) into resc from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
       where ci.org_id = o.id and ci.state = 'attiva' and role_rank(coalesce(ci.role_override, vo.role)) >= 1
         and (ci.rest_until is null or ci.rest_until <= now()) and (ci.training_until is null or ci.training_until <= now());
      need_d := free_v - drivers; need_r := free_v * 2 - resc;
      for c in
        select ci.id, coalesce(ci.role_override, vo.role) as role from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
         where ci.org_id = o.id and ci.state = 'riposo' and ci.rest_until > now() and card_borrower(ci.id) is null
           and (ci.expires_at is null or ci.expires_at > now()) and (ci.training_until is null or ci.training_until <= now())
         order by (coalesce(ci.role_override, vo.role) = 'autista') desc, (vo.avanzato or vo.role in ('soccorritore_avanzato', 'caposervizio')) desc, ci.rest_until desc
      loop
        exit when need_d <= 0 and need_r <= 0;
        continue when (c.role = 'autista' and need_d <= 0) or (c.role <> 'autista' and need_r <= 0);
        perform set_config('app.money_reason', 'Ricarica volontari (automatica)', true);
        update organizations set funds = funds - auto_refill_cost() where id = o.id and funds >= auto_refill_cost();
        exit when not found;
        update card_inventory set state = 'attiva', rest_until = null, energy = 100, energy_updated_at = now(), services_since_rest = 0
         where id = c.id;
        if c.role = 'autista' then need_d := need_d - 1; drivers := drivers + 1; else need_r := need_r - 1; end if;
      end loop;
    end if;
    perform set_config('app.money_reason', '', true);
    continue when drivers = 0;

    -- ambulanze libere con la posizione calcolata una volta sola
    v_rid := gen_random_uuid();
    insert into _auto_free (rid, id, model_id, base_id, bloc, vpos, certification, equipment, provides, transfer_only, transport_only, electric, range_left, sf)
    select v_rid, vv.id, vv.model_id, vv.base_id, b.location, coalesce(vehicle_position(vv.id, null), b.location),
           vv.certification, vv.equipment, vehicle_provides(vv.equipment), (vm.transfer_only and not coalesce(vv.long_emergency, false)), vv.auto_transport_only, vm.electric,
           case when vm.electric then vv.battery_pct / 100.0 * vm.range_km else null end,
           vm.speed_factor * (1 + 0.12 * coalesce(vv.speed_level, 0))
      from vehicles vv join bases b on b.id = vv.base_id join vehicle_models vm on vm.id = vv.model_id
     where vv.org_id = o.id and vv.status = 'disponibile' and vv.wear < 80 and vv.odometer_km - vv.service_km < service_interval_km() and not vv.issue_open and (vv.fuel_liters >= 5 or ((select coalesce(vm_e.electric, false) from vehicle_models vm_e where vm_e.id = vv.model_id) and coalesce(vv.battery_pct, 100) >= 5)) and vehicle_borrower(vv.id) is null and vv.base_id = any(o.auto_base_ids)
       and not vm.automedica and not vm.boat and not coalesce(vm.maxi, false);
    select count(*) into free_cnt from _auto_free where _auto_free.rid = v_rid;

    -- (0359) si parte dai SERVIZI vicini e per ognuno si cerca il mezzo libero più vicino: molto più leggero che provare ogni mezzo
    create temp table if not exists _auto_cand (rid uuid, id uuid, prio int, steal boolean) on commit drop;
    insert into _auto_cand
    select v_rid, mm.id, case mm.code when 'rosso' then 0 when 'giallo' then 1 else 2 end, false
      from missions mm
     where mm.status = 'aperta' and now() between mm.opens_at and mm.expires_at
       and mm.slots_taken < mm.slots_total and mm.event_ends_at is null and mm.category not in ('grande_evento', 'mare')
       and (o.auto_steal_red or mm.opens_at <= now() - interval '60 seconds')
       and (case when mm.transport = 'trasferimento' then 'trasferimenti'
                 when mm.code = 'nessuno' then 'ordinari' else mm.code::text end) = any(o.auto_codes)
       and exists (select 1 from _auto_free f where f.rid = v_rid and st_dwithin(f.bloc, mm.location, 20000))
       and not exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.org_id = o.id and x.status in ('in_viaggio', 'sul_posto'));
    if o.auto_steal_red and ('rosso' = any(o.auto_codes) or 'giallo' = any(o.auto_codes)) then
      insert into _auto_cand
      select v_rid, mm.id,
             case when mm.code = 'rosso' and exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.org_id = o.id and x.status in ('in_viaggio', 'sul_posto')) then -1
                  when mm.code = 'rosso' then 0 else 1 end, true
        from missions mm
       where mm.code::text = any(o.auto_codes) and mm.code in ('rosso', 'giallo') and mm.transport is distinct from 'trasferimento'
         and mm.event_ends_at is null and mm.category not in ('grande_evento', 'mare')
         and mm.status in ('aperta', 'completa', 'in_corso')
         and exists (select 1 from _auto_free f where f.rid = v_rid and st_dwithin(f.bloc, mm.location, 20000))
         and not exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.status <> 'annullata' and x.arrives_at <= now())
         and (
           (mm.code = 'rosso' and mm.slots_taken < mm.slots_total
             and (select count(*) from mission_assignments x where x.mission_id = mm.id and x.org_id = o.id and x.status in ('in_viaggio', 'sul_posto')) = 1)
           or (
             not exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.org_id = o.id and x.status in ('in_viaggio', 'sul_posto'))
             and exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.status = 'in_viaggio')
             and not (mm.code = 'rosso' and exists (select 1 from mission_assignments x where x.mission_id = mm.id and x.status in ('in_viaggio', 'sul_posto')
                              group by x.org_id having count(*) >= 2))));
    end if;

    for cm in select ca.id, min(ca.prio) prio, bool_or(ca.steal) steal from _auto_cand ca where ca.rid = v_rid group by ca.id order by 2, random() loop
      exit when free_cnt <= o.auto_reserve or drivers <= 0;
      select * into m from missions where id = cm.id;
      select f.* into v from _auto_free f
       where f.rid = v_rid and not f.used
         and (not f.transfer_only or m.transport = 'trasferimento') and (not f.transport_only or m.transport = 'trasferimento' or m.code = 'nessuno')
         and (not cm.steal or (not f.transfer_only and not f.transport_only))
         and vehicle_use_ok(f.id, m.category::text, m.transport::text)
         and f.certification >= m.min_certification and m.requires <@ f.provides
         and st_dwithin(f.bloc, m.location, 20000) and st_dwithin(f.vpos, m.location, o.auto_max_km * 1000)
         and island_of(f.bloc) is not distinct from island_of(m.location)
         and (case when f.electric then planned_km(m.id, f.base_id) <= f.range_left else true end)
       order by st_distance(f.vpos, m.location) limit 1;
      continue when not found;
      -- corsa contro un mezzo già in viaggio: si parte solo se si arriva prima
      if cm.steal and cm.prio >= 0 and not (m.status = 'aperta' and now() between m.opens_at and m.expires_at and m.slots_taken < m.slots_total) then
        continue when not (st_distance(v.vpos, m.location) / v.sf < (
          select min(st_distance(coalesce(vehicle_position(x.vehicle_id, null), xb.location), m.location)
                     / ((select vm.speed_factor from vehicle_models vm where vm.id = xv.model_id) * (1 + 0.12 * coalesce(xv.speed_level, 0))))
            from mission_assignments x join vehicles xv on xv.id = x.vehicle_id join bases xb on xb.id = x.base_id
           where x.mission_id = m.id and x.status = 'in_viaggio'));
      end if;

      need_drv := coalesce((m.required_roles->>'autista')::int, 0);
      select coalesce(sum(value::int), 0) into need_adv from jsonb_each_text(m.required_roles)
       where key <> 'autista' and role_rank(key::volunteer_role) >= 2;
      need_base := coalesce((m.required_roles->>'soccorritore_base')::int, 0);
      crew := '{}'; adv_drv := 0;

      for c in
        select ci.id, (vo.avanzato or vo.role in ('soccorritore_avanzato', 'caposervizio')) as avanzato from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
         where ci.org_id = o.id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista'
           and (ci.rest_until is null or ci.rest_until <= now()) and (ci.expires_at is null or ci.expires_at > now())
           and (ci.training_until is null or ci.training_until <= now())
         order by ((vo.avanzato or vo.role in ('soccorritore_avanzato', 'caposervizio')) and need_adv > 0) desc, current_energy(ci.id) desc
         limit need_drv
      loop
        crew := crew || c.id; if c.avanzato then adv_drv := adv_drv + 1; end if;
      end loop;
      continue when cardinality(crew) < need_drv;

      picked := 0;
      for c in
        select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
         where ci.org_id = o.id and ci.state = 'attiva' and role_rank(coalesce(ci.role_override, vo.role)) >= 2
           and (ci.rest_until is null or ci.rest_until <= now()) and (ci.expires_at is null or ci.expires_at > now())
           and (ci.training_until is null or ci.training_until <= now()) and ci.id <> all(crew)
         order by ((coalesce(ci.role_override, vo.role) = 'medico') = (coalesce((m.required_roles->>'medico')::int, 0) > 0)) desc, current_energy(ci.id) desc
         limit greatest(0, need_adv - adv_drv)
      loop
        crew := crew || c.id; picked := picked + 1;
      end loop;
      continue when picked < greatest(0, need_adv - adv_drv);

      extra := greatest(0, need_adv + need_base - adv_drv - picked);
      if cardinality(crew) + extra < 2 then extra := 2 - cardinality(crew); end if;
      for c in
        select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
         where ci.org_id = o.id and ci.state = 'attiva' and role_rank(coalesce(ci.role_override, vo.role)) >= 1
           and (ci.rest_until is null or ci.rest_until <= now()) and (ci.expires_at is null or ci.expires_at > now())
           and (ci.training_until is null or ci.training_until <= now()) and ci.id <> all(crew)
         order by role_rank(coalesce(ci.role_override, vo.role)), current_energy(ci.id) desc
         limit extra
      loop
        crew := crew || c.id;
      end loop;
      continue when cardinality(crew) < 2 or cardinality(crew) > 4;

      begin
        a := claim_mission_as(o.id, m.id, v.id, crew);
        update mission_assignments set auto = true where id = a.id;
        update _auto_free set used = true where _auto_free.rid = v_rid and _auto_free.id = v.id;
        n := n + 1; free_cnt := free_cnt - 1; drivers := drivers - need_drv;
      exception when others then
        null;
      end;
    end loop;
  end loop;
  return n;
end $function$;

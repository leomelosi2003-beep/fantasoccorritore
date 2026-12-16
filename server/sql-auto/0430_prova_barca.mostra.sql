-- 0430: prova (annullata) a mandare una barca di Croce Verde sul servizio in mare più vicino, per vedere dove si blocca
do $$
declare me uuid; mis record; veh record; crew uuid[]; r text; nb int; ns int;
begin
  select id into me from organizations where name = 'Croce Verde Livorno';
  for mis in select m.id, m.title, m.location from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now() loop
    select v.id, v.call_sign, v.status, round(st_distance(coalesce(v.moor_location, b.location), mis.location)/1000) km into veh
      from vehicles v join vehicle_models vm on vm.id = v.model_id join bases b on b.id = v.base_id
      where vm.boat and v.org_id = me order by st_distance(coalesce(v.moor_location, b.location), mis.location) limit 1;
    exit when veh.km <= 30;
  end loop;
  raise notice 'ESITO servizio "%", barca % (%), a % km', mis.title, veh.call_sign, veh.status, veh.km;
  select count(*) filter (where coalesce(ci.role_override, vo.role) = 'bagnino'),
         count(*) filter (where coalesce(ci.role_override, vo.role) in ('soccorritore_base','soccorritore_avanzato'))
    into nb, ns
    from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and (ci.expires_at is null or ci.expires_at > now());
  raise notice 'ESITO carte CVL: bagnini %, soccorritori %; stato bagnini: %', nb, ns, (select string_agg(s || ' ' || c, ', ') from (select ci.state::text s, count(*) c from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'bagnino' group by 1) q);
  select array_agg(id) into crew from (
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'bagnino'
       and (ci.expires_at is null or ci.expires_at > now()) and ci.state not in ('in_servizio','scaduta') order by ci.state limit 1)
    union all
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato'
       and (ci.expires_at is null or ci.expires_at > now()) and ci.state not in ('in_servizio','scaduta') order by ci.state limit 1)) x;
  raise notice 'ESITO equipaggio trovato: % carte', coalesce(array_length(crew, 1), 0);
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  begin
    perform claim_mission(mis.id, veh.id, crew);
    raise exception 'OK_PARTITA';
  exception when others then raise notice 'ESITO invio: %', sqlerrm; end;
end $$;

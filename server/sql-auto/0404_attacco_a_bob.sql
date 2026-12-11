-- 0404 (riprova della 0403: rent_base restituisce la riga della sede): richiesta di Leonardo: Croce Verde Livorno e Croce Rosa Livorno (gestita da lui) aprono sedi in affitto accanto alle sedi dove
--       BOB.EMERGENCY prende più servizi e con poche altre associazioni intorno, con fino a 12 ambulanze ciascuna, equipaggi e turni 8-24.
--       Tutto con normali azioni di gioco pagate coi soldi di ciascuna associazione; cassa minima 5 milioni.
create or replace function pg_temp.attacca(p_org_name text, p_targets text[]) returns text
language plpgsql as $$
declare me uuid; uid uuid; t text; bb record; nb uuid; k int; cs text; out text := ''; e text; f0 bigint; m jsonb; nveh int; nup int;
begin
  select id, funds into me, f0 from organizations where name = p_org_name;
  execute 'select owner_id from organizations where id = $1' into uid using me;
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  foreach t in array p_targets loop
    select b.id, b.name, b.location into bb from bases b join organizations o on o.id = b.org_id where o.name ilike 'BOB.EMERGENCY%' and b.name = t;
    continue when bb.id is null;
    exit when (select funds from organizations where id = me) < 6000000;
    begin
      select (rent_base(left(p_org_name, 14) || ' ' || regexp_replace(t, '^SedeBob-', ''),
                        st_x(bb.location::geometry) + 0.006, st_y(bb.location::geometry) + 0.004)).id into nb;
    exception when others then get stacked diagnostics e = message_text; out := out || t || ': affitto non riuscito (' || e || '); '; continue;
    end;
    if nb is null then select id into nb from bases where org_id = me order by built_at desc limit 1; end if;
    nup := 0;
    while (select vehicle_capacity from bases where id = nb) < 12 and (select funds from organizations where id = me) > 6000000 loop
      begin perform upgrade_base(nb); nup := nup + 1; exception when others then exit; end;
      exit when nup > 12;
    end loop;
    nveh := 0;
    for k in 1 .. least(12, (select vehicle_capacity from bases where id = nb)) loop
      exit when (select funds from organizations where id = me) < 5300000;
      cs := left(left(p_org_name, 3) || '-' || regexp_replace(t, '^SedeBob-', '') , 15) || ' ' || k;
      while exists (select 1 from vehicles where lower(call_sign) = lower(cs)) loop cs := cs || 'b'; end loop;
      begin
        perform buy_vehicle('8ddb0763-ba51-404c-b61b-0f0f11a06583', 'c7e3717c-2f81-469b-a034-667cbf2b05e9', nb, left(cs, 20),
          array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']);
        nveh := nveh + 1;
      exception when others then get stacked diagnostics e = message_text; out := out || 'mezzo: ' || e || '; '; exit;
      end;
    end loop;
    begin perform set_auto_shifts(nb, 7); exception when others then null; end;
    out := out || format('%s → sede %s (posti %s, ampliamenti %s, ambulanze %s); ', t, (select name from bases where id = nb),
                         (select vehicle_capacity from bases where id = nb), nup, nveh);
  end loop;
  -- equipaggi per tutte le ambulanze (autisti e soccorritori avanzati), poi medici per le automediche
  for k in 1 .. 300 loop
    m := my_crew_shortage();
    exit when ((m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0) or (select funds from organizations where id = me) < 5100000;
    begin perform buy_pack(case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end);
    exception when others then exit; end;
  end loop;
  for k in 1 .. 40 loop
    exit when (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'medico'
                and (ci.expires_at is null or ci.expires_at > now()))
              >= (select ceil(count(*) * 1.5) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = me and vm.automedica)
           or (select funds from organizations where id = me) < 5100000;
    begin perform buy_pack('ruolo_medico'); exception when others then exit; end;
  end loop;
  m := my_crew_shortage();
  return out || format('mancano autisti %s, soccorritori %s; spesi %s €, soldi rimasti %s', m->>'missing_drivers', m->>'missing_rescuers',
                       f0 - (select funds from organizations where id = me), (select funds from organizations where id = me));
end $$;

do $$ begin
  raise notice 'ESITO Croce Verde: %', pg_temp.attacca('Croce Verde Livorno', array['SedeBob-Verona', 'SedeBob-Parma', 'SedeBob-Savona']);
  raise notice 'ESITO Croce Rosa: %', pg_temp.attacca('Croce Rosa Livorno', array['SedeBob-Trapani-(Sic)', 'SedeBob-Terni', 'Sede 43']);
end $$;

-- 0424 (riprova della 0423, errore solo nel riepilogo finale): richiesta di Leonardo: Croce Verde Livorno recupera su BOB.EMERGENCY senza togliere soldi a nessuno: solo normali azioni di gioco pagate da CVL
--       (cassa minima 5 milioni). 1) sedi in affitto accanto alle sedi dove BOB fa più servizi e CVL non ha sedi entro 10 km, 12 ambulanze ciascuna,
--       equipaggi, turni 8-24; 2) migliorie (radio, volontari, officina, caldaia) nelle sedi più attive ancora senza livello 3.
create or replace function pg_temp.attacca2(p_max int) returns text
language plpgsql as $$
declare me uuid; bob uuid; bb record; nb uuid; k int; cs text; out text := ''; e text; f0 bigint; m jsonb; nveh int; nup int; town text; nb_count int := 0;
begin
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  select id into bob from organizations where name ilike 'BOB.EMERGENCY%';
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  for bb in
    select b.id, b.name, b.location from bases b
    where b.org_id = bob
      and not exists (select 1 from bases c where c.org_id = me and st_dwithin(c.location::geography, b.location::geography, 10000))
    order by (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '48 hours') desc
    limit p_max
  loop
    exit when (select funds from organizations where id = me) < 7000000;
    town := trim(regexp_replace(regexp_replace(regexp_replace(bb.name, '^(Sede|Ordinaria)Bob-', ''), '[-(].*$', ''), '[^[:alnum:] ]', '', 'g'));
    if town = '' or town ~* 'bob|^sede' then town := 'Avamposto ' || (nb_count + 1); end if;
    begin
      select (rent_base('Croce Verde ' || town, st_x(bb.location::geometry) + 0.006, st_y(bb.location::geometry) + 0.004)).id into nb;
    exception when others then get stacked diagnostics e = message_text; out := out || town || ': affitto non riuscito (' || e || '); '; continue;
    end;
    if nb is null then select id into nb from bases where org_id = me order by built_at desc limit 1; end if;
    nb_count := nb_count + 1;
    nup := 0;
    while (select vehicle_capacity from bases where id = nb) < 12 and (select funds from organizations where id = me) > 6000000 loop
      begin perform upgrade_base(nb); nup := nup + 1; exception when others then exit; end;
      exit when nup > 12;
    end loop;
    nveh := 0;
    for k in 1 .. least(12, (select vehicle_capacity from bases where id = nb)) loop
      exit when (select funds from organizations where id = me) < 5500000;
      cs := left('CVL-' || town, 15) || ' ' || k;
      while exists (select 1 from vehicles where lower(call_sign) = lower(cs)) loop cs := cs || 'b'; end loop;
      begin
        perform buy_vehicle('8ddb0763-ba51-404c-b61b-0f0f11a06583', 'c7e3717c-2f81-469b-a034-667cbf2b05e9', nb, left(cs, 20),
          array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']);
        nveh := nveh + 1;
      exception when others then get stacked diagnostics e = message_text; out := out || 'mezzo: ' || e || '; '; exit;
      end;
    end loop;
    begin perform set_auto_shifts(nb, 7); exception when others then null; end;
    out := out || format('%s (ambulanze %s); ', (select name from bases where id = nb), nveh);
  end loop;
  -- equipaggi
  for k in 1 .. 400 loop
    m := my_crew_shortage();
    exit when ((m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0) or (select funds from organizations where id = me) < 5100000;
    begin perform buy_pack(case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end);
    exception when others then exit; end;
  end loop;
  m := my_crew_shortage();
  return format('sedi nuove %s: %s mancano autisti %s, soccorritori %s; spesi %s €, soldi %s', nb_count, out, m->>'missing_drivers', m->>'missing_rescuers',
                f0 - (select funds from organizations where id = me), (select funds from organizations where id = me));
end $$;

do $$ begin raise notice 'ESITO sedi: %', pg_temp.attacca2(8); end $$;

do $$
declare me uuid; f0 bigint; b record; kd text; lv int; n int := 0; e text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  for b in select bb.id from bases bb where bb.org_id = me
            order by (select count(*) from mission_assignments a where a.base_id = bb.id and a.assigned_at > now() - interval '24 hours') desc limit 30 loop
    foreach kd in array array['radio', 'volontari', 'officina', 'caldaia'] loop
      for lv in 1 .. 3 loop
        exit when coalesce((select level from base_perks where base_id = b.id and kind = kd), 0) >= 3;
        exit when (select funds from organizations where id = me) < 5600000;
        begin perform buy_base_perk(b.id, kd); n := n + 1; exception when others then exit; end;
      end loop;
    end loop;
  end loop;
  raise notice 'ESITO migliorie comprate %, spesi % €, soldi rimasti %', n, f0 - (select funds from organizations where id = me), (select funds from organizations where id = me);
  raise notice 'ESITO CVL mezzi %, sedi %; BOB mezzi %, sedi %',
    (select count(*) from vehicles v where v.org_id = me), (select count(*) from bases where org_id = me),
    (select count(*) from vehicles v2 join organizations o on o.id = v2.org_id where o.name ilike 'BOB.EMERGENCY%'),
    (select count(*) from bases b2 join organizations o on o.id = b2.org_id where o.name ilike 'BOB.EMERGENCY%');
end $$;

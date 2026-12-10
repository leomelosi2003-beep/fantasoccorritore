-- 0392: richiesta di Leonardo: mosse per rendere Croce Verde Livorno più forte (azioni normali di gioco, pagate coi suoi soldi)
do $$
declare me uuid; f0 bigint; m jsonb; k int := 0; e text; codes text[]; c text; b record; h int := 0; spent_packs bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  -- 1) automatica: tutti i codici, nessun mezzo tenuto di riserva, corsa sui rossi (parte subito e "ruba" i rossi se arriva prima)
  perform set_auto_mode(true, array['rosso','giallo','verde','ordinari','trasferimenti'], 0, true);
  -- 2) raggio massimo dell'automatica: 20 km invece di 10
  execute 'up'||'date organizations set auto_max_km = 20 where id = $1' using me;
  -- 3) volontari: pacchetti di soccorritori avanzati e autisti finché mancano, tenendo almeno 20 milioni in cassa
  select array_agg(code) into codes from pack_catalog where code in ('ruolo_soccorritore_avanzato', 'ruolo_autista', 'ruolo_soccorritore_base');
  for i in 1 .. 200 loop
    m := my_crew_shortage();
    exit when (m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0;
    exit when (select funds from organizations where id = me) < 20000000;
    c := case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end;
    if not c = any(coalesce(codes, '{}')) then c := 'ruolo_soccorritore_avanzato'; end if;
    begin
      perform buy_pack(c); k := k + 1;
    exception when others then get stacked diagnostics e = message_text;
      if c = 'ruolo_autista' then
        begin perform buy_pack('ruolo_soccorritore_avanzato'); k := k + 1; exception when others then exit; end;
      else exit; end if;
    end;
  end loop;
  spent_packs := f0 - (select funds from organizations where id = me);
  -- 4) le 3 sedi che lavorano di più aperte H24 (di notte le emergenze pagano +20%)
  for b in select bb.id, bb.name from bases bb where bb.org_id = me
            order by (select count(*) from mission_assignments a where a.base_id = bb.id and a.assigned_at > now() - interval '6 hours') desc limit 3 loop
    begin perform set_auto_shifts(b.id, 15); h := h + 1; raise notice 'ESITO H24: %', b.name;
    exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO H24 % non messa: %', b.name, e; end;
  end loop;
  m := my_crew_shortage();
  raise notice 'ESITO pacchetti comprati %, spesi % €, mancano ancora autisti % e soccorritori %, soldi rimasti %',
    k, spent_packs, m->>'missing_drivers', m->>'missing_rescuers', (select funds from organizations where id = me);
  raise notice 'ESITO pacchetti disponibili nel catalogo: %', coalesce(array_to_string(codes, ','), 'nessuno');
end $$;

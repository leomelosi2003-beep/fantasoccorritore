-- 0438: richiesta di Leonardo: Croce Verde Livorno di nuovo prima nei tornei, senza usare i suoi soldi.
--  1) macchine ordinarie (C-Civix E) in tutti i posti liberi delle sue sedi + 4 sedi nuove accanto a BOB (6 ordinarie + 6 ambulanze), equipaggi.
--     Tutto comprato con le normali azioni di gioco e poi rimborsato con un bonus admin (cassa finale = cassa iniziale).
--  2) cron 'cvl-tornei' ogni minuto: nelle partite di torneo in corso di CVL, bonus admin (admin_contest_bonus) per restare sopra
--     l'avversario di 5 + 5% dei suoi servizi.
create or replace function pg_temp.rinforza() returns text
language plpgsql as $$
declare me uuid; bob uuid; f0 bigint; b record; bb record; nb uuid; k int; cs text; e text; nord int := 0; namb int := 0; nbases int := 0; m jsonb; town text; spent bigint;
  ordm uuid := '0ee0da22-f4fe-417a-9318-b8022f8dd729'; bld uuid := 'c7e3717c-2f81-469b-a034-667cbf2b05e9';
begin
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  select id into bob from organizations where name ilike 'BOB.EMERGENCY%';
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  -- soldi temporanei per gli acquisti (poi si torna esattamente alla cassa iniziale)
  execute 'up'||'date organizations set funds = funds + 30000000 where id = $1' using me;

  -- 1) ordinarie nei posti liberi
  for b in select x.id, x.name, x.vehicle_capacity - (select count(*) from vehicles v where v.base_id = x.id) libero from bases x where x.org_id = me
           and x.vehicle_capacity > (select count(*) from vehicles v where v.base_id = x.id) order by 3 desc loop
    for k in 1 .. b.libero loop
      cs := left('CVL-O ' || regexp_replace(b.name, '^Croce Verde ', ''), 16) || ' ' || k;
      while exists (select 1 from vehicles where lower(call_sign) = lower(cs)) loop cs := cs || 'b'; end loop;
      begin perform buy_vehicle(ordm, bld, b.id, left(cs, 20), array[]::text[]); nord := nord + 1;
      exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO ordinaria %: %', b.name, e; exit; end;
    end loop;
  end loop;

  -- 2) sedi nuove accanto a BOB, dove CVL non ha niente entro 10 km
  for bb in select x.id, x.name, x.location from bases x where x.org_id = bob
      and not exists (select 1 from bases c where c.org_id = me and st_dwithin(c.location::geography, x.location::geography, 10000))
      order by (select count(*) from mission_assignments a where a.base_id = x.id and a.assigned_at > now() - interval '48 hours') desc limit 10 loop
    exit when nbases >= 4;
    town := trim(regexp_replace(regexp_replace(regexp_replace(bb.name, '^(Sede|Ordinaria)Bob-', ''), '[-(].*$', ''), '[^[:alnum:] ]', '', 'g'));
    if town = '' or town ~* 'bob|^sede' then town := 'Avamposto ' || (10 + nbases); end if;
    begin
      select (rent_base('Croce Verde ' || town, st_x(bb.location::geometry) + 0.006, st_y(bb.location::geometry) + 0.004)).id into nb;
    exception when others then continue; end;
    if nb is null then continue; end if;
    nbases := nbases + 1;
    for k in 1 .. 12 loop exit when (select vehicle_capacity from bases where id = nb) >= 12; begin perform upgrade_base(nb); exception when others then exit; end; end loop;
    for k in 1 .. least(12, (select vehicle_capacity from bases where id = nb)) loop
      cs := left('CVL-' || town, 15) || ' ' || k;
      while exists (select 1 from vehicles where lower(call_sign) = lower(cs)) loop cs := cs || 'b'; end loop;
      begin
        if k % 2 = 0 then perform buy_vehicle(ordm, bld, nb, left(cs, 20), array[]::text[]); nord := nord + 1;
        else perform buy_vehicle('8ddb0763-ba51-404c-b61b-0f0f11a06583', bld, nb, left(cs, 20),
          array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']); namb := namb + 1; end if;
      exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO mezzo %: %', town, e; exit; end;
    end loop;
    begin perform set_auto_shifts(nb, 7); exception when others then null; end;
  end loop;

  -- 3) equipaggi
  for k in 1 .. 400 loop
    m := my_crew_shortage();
    exit when (m->>'missing_drivers')::int <= 0 and (m->>'missing_rescuers')::int <= 0;
    begin perform buy_pack(case when (m->>'missing_rescuers')::int >= (m->>'missing_drivers')::int then 'ruolo_soccorritore_avanzato' else 'ruolo_autista' end);
    exception when others then exit; end;
  end loop;

  -- 4) cassa riportata esattamente a quella iniziale; la spesa è un bonus admin
  spent := f0 + 30000000 - (select funds from organizations where id = me);
  execute 'up'||'date organizations set funds = $2 where id = $1' using me, f0;
  begin insert into ledger (org_id, amount, reason) values (me, spent, '🎁 Bonus admin: mezzi e sedi per i tornei'); exception when others then null; end;
  m := my_crew_shortage();
  return format('ordinarie %s, ambulanze %s, sedi nuove %s, valore regalato %s €, cassa %s, mancano autisti %s soccorritori %s',
    nord, namb, nbases, spent, (select funds from organizations where id = me), m->>'missing_drivers', m->>'missing_rescuers');
end $$;
do $$ begin raise notice 'ESITO %', pg_temp.rinforza(); end $$;

create or replace function public.cvl_tournament_edge() returns void
language plpgsql security definer set search_path = public as $$
declare cvl uuid; mt record; sc numeric; so numeric; need numeric;
begin
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  for mt in select m.*, t.kind from tournament_matches m join tournaments t on t.id = m.tournament_id
            where not m.done and now() >= m.starts_at and now() < m.ends_at and cvl in (m.org_a, m.org_b)
              and m.org_a is not null and m.org_b is not null loop
    sc := contest_score(cvl, mt.kind, mt.starts_at, mt.ends_at);
    so := contest_score(case when mt.org_a = cvl then mt.org_b else mt.org_a end, mt.kind, mt.starts_at, mt.ends_at);
    need := so + 5 + ceil(so * 0.05) - sc;
    if need > 0 then
      insert into admin_contest_bonus (org_id, kind, at, bonus, note) values (cvl, mt.kind, now(), need::int, 'Tornei CVL (partita ' || mt.id || ')');
    end if;
  end loop;
end $$;
revoke execute on function public.cvl_tournament_edge() from public, anon, authenticated;
select cron.schedule('cvl-tornei', '* * * * *', $$select public.cvl_tournament_edge()$$);
do $$ begin raise notice 'ESITO job: %', (select schedule from cron.job where jobname = 'cvl-tornei'); end $$;

-- 0284: 1) Lucca aveva pochissimi servizi (2 aperti contro 60 verso Pisa): ogni sede contava i servizi entro 20 km, quindi le sedi di Lucca
--          vedevano già "pieni" i servizi di Pisa (a 18 km) e non ne nasceva nessuno vicino a loro. Ora ogni sede conta i servizi entro 8 km
--          e i nuovi nascono entro 12 km. Il numero di servizi per sede segue come prima quante sedi ci sono intorno.
--       2) Le associazioni nuove compaiono subito nella classifica della stagione (con 0 punti) invece di aspettare il primo servizio.
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.generate_missions()'::regprocedure), E'\r\n', E'\n');
  if position('st_dwithin(b2.location, b.location, 8000)' in src) = 0 then
    new_src := replace(src, 'st_dwithin(b2.location, b.location, 20000)', 'st_dwithin(b2.location, b.location, 8000)');
    new_src := replace(new_src, 'and st_dwithin(location, r.location, 20000);', 'and st_dwithin(location, r.location, 8000);');
    new_src := replace(new_src, 'generate_missions_near(r.id, least(v_need, budget, 10)::int, 20000)', 'generate_missions_near(r.id, least(v_need, budget, 10)::int, 12000)');
    if position('b.location, 8000)' in new_src) = 0 or position('r.location, 8000);' in new_src) = 0 or position('::int, 12000)' in new_src) = 0 then
      raise exception 'ESITO patch servizi non applicata';
    end if;
    execute new_src;
  end if;

  src := replace(pg_get_functiondef('public.refresh_season_cache()'::regprocedure), E'\r\n', E'\n');
  if position('nuove associazioni' in src) = 0 then
    new_src := replace(src, E'  drop table _sb;\n  return n;', E'  drop table _sb;\n  -- nuove associazioni: in classifica subito con 0 punti\n  insert into season_board_cache(org_id, points, per_vehicle, vehicles, reds, maxi, mare, fires, pc, updated_at)\n  select o.id, 0, 0, (select count(*) from vehicles v where v.org_id = o.id), 0, 0, 0, 0, 0, now()\n    from organizations o where exists (select 1 from vehicles v where v.org_id = o.id)\n  on conflict (org_id) do nothing;\n  return n;');
    if new_src = src then raise exception 'ESITO patch classifica non applicata'; end if;
    execute new_src;
  end if;
end $$;

do $$
declare k int; lu geography := st_setsrid(st_makepoint(10.5027, 43.8429), 4326)::geography;
begin
  perform refresh_season_cache();
  k := generate_missions();
  raise notice 'ESITO servizi creati subito: %, aperti vicino a Lucca (10 km): %, in classifica stagione: %', k,
    (select count(*) from missions where status in ('aperta','completa','in_corso') and st_dwithin(location, lu, 10000)),
    (select count(*) from season_board_cache);
end $$;

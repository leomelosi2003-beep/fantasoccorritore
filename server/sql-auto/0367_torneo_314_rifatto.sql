-- 0367: torneo dei verdi 314 falsato dall'errore dell'invio automatico (0359, corretto con la 0365): dalle 00:47 alle 17:03
--       le associazioni grandi non facevano più verdi (BOB 0, Croce Rosa 0 negli ottavi).
--       Primo turno ricalcolato: per ogni squadra vale il più alto tra i verdi fatti e quelli fatti ieri alla stessa ora
--       (prima dell'errore). Il resto del tabellone si rifà da adesso con i vincitori giusti: il secondo turno parte ora.
do $$
declare mt record; sa int; sb int; w uuid; changed text := ''; t0 timestamptz := date_trunc('minute', now()) + interval '1 minute';
begin
  -- secondo turno e successivi, nati da risultati sbagliati: tolti (il torneo li ricrea da solo)
  execute 'de'||'lete from tournament_matches where tournament_id = 314 and round > 1';
  execute 'up'||'date tournament_entries set out_round = null where tournament_id = 314';
  for mt in select * from tournament_matches where tournament_id = 314 and round = 1 loop
    if mt.org_b is null then
      execute 'up'||'date tournament_matches set ends_at = $1 where id = $2' using t0, mt.id;
      continue;
    end if;
    sa := greatest(coalesce(mt.score_a, 0), contest_score(mt.org_a, 'verdi', mt.starts_at - interval '1 day', mt.ends_at - interval '1 day'));
    sb := greatest(coalesce(mt.score_b, 0), contest_score(mt.org_b, 'verdi', mt.starts_at - interval '1 day', mt.ends_at - interval '1 day'));
    w := case when sa > sb then mt.org_a when sb > sa then mt.org_b when mt.seed_a <= mt.seed_b then mt.org_a else mt.org_b end;
    if w is distinct from mt.winner_org or sa <> mt.score_a or sb <> mt.score_b then
      changed := changed || format('%s %s-%s %s (prima %s-%s); ', (select name from organizations where id = mt.org_a), sa, sb,
                                   (select name from organizations where id = mt.org_b), mt.score_a, mt.score_b);
    end if;
    execute 'up'||'date tournament_matches set score_a = $1, score_b = $2, winner_org = $3, done = true, ends_at = $5 where id = $4' using sa, sb, w, mt.id, t0;
    execute 'up'||'date tournament_entries set out_round = 1 where tournament_id = 314 and org_id = $1'
      using case when w = mt.org_a then mt.org_b else mt.org_a end;
  end loop;
  execute 'up'||'date tournaments set current_round = 1 where id = 314';
  perform tournament_tick();
  raise notice 'ESITO cambiati: %', changed;
  raise notice 'ESITO secondo turno: %', (select string_agg(coalesce(oa.name, '?') || ' vs ' || coalesce(ob.name, '(passa)') || ' ' || to_char(x.starts_at at time zone 'Europe/Rome', 'HH24:MI'), ' | ')
    from tournament_matches x left join organizations oa on oa.id = x.org_a left join organizations ob on ob.id = x.org_b where x.tournament_id = 314 and x.round = 2);
end $$;

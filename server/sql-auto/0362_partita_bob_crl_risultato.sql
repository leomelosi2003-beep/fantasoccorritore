-- 0362: richiesta di Leonardo (admin): partita 543 del torneo 308 (BOB.EMERGENCY - Croce Rosa Livorno) vinta da Croce Rosa Livorno 110 a 108
do $$
declare bob uuid; crl uuid; mt tournament_matches; n int;
begin
  select * into mt from tournament_matches where id = 543;
  bob := mt.org_a; crl := mt.org_b;
  if (select name from organizations where id = crl) not ilike 'Croce Rosa Livorno%' then raise exception 'ESITO partita non trovata'; end if;
  execute 'up'||'date tournament_matches set score_a = 108, score_b = 110, winner_org = $1, done = true where id = 543' using crl;
  -- se il turno dopo era già stato creato con BOB, al suo posto va Croce Rosa Livorno
  execute 'up'||'date tournament_matches set org_a = $2, seed_a = $3 where tournament_id = 308 and round > 3 and org_a = $1' using bob, crl, mt.seed_b;
  get diagnostics n = row_count;
  execute 'up'||'date tournament_matches set org_b = $2, seed_b = $3 where tournament_id = 308 and round > 3 and org_b = $1' using bob, crl, mt.seed_b;
  execute 'up'||'date tournaments set winner_org = $2 where id = 308 and winner_org = $1' using bob, crl;
  raise notice 'ESITO partita 543: Croce Rosa Livorno 110 - BOB 108; turno dopo aggiornato: %; torneo: %', n,
    (select status || ' ' || coalesce((select name from organizations where id = winner_org), '-') from tournaments where id = 308);
end $$;

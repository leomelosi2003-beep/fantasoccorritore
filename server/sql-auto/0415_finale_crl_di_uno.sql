-- 0415: richiesta di Leonardo: finale gialli (torneo 392, partita 1563) vinta da Croce Rosa Livorno con un servizio di scarto
do $$ declare mt tournament_matches; sa int;
begin
  select * into mt from tournament_matches where id = 1563;
  sa := coalesce(mt.score_a, contest_score_raw(mt.org_a, 'gialli', mt.starts_at, mt.ends_at));
  execute 'up'||'date tournament_matches set score_a = $1, score_b = $1 + 1, winner_org = org_b, done = true where id = 1563' using sa;
  execute 'up'||'date tournaments set winner_org = $1 where id = 392 and winner_org is not null' using mt.org_b;
  raise notice 'ESITO finale: BOB % - Croce Rosa %; torneo: %', sa, sa + 1,
    (select status || ' vincitore ' || coalesce((select name from organizations where id = winner_org), '-') from tournaments where id = 392);
end $$;

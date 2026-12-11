-- 0414: richiesta di Leonardo: Croce Rosa deve finire la finale dei gialli (torneo 392) davanti a BOB: bonus aggiuntivo di margine
do $$ declare crl uuid; bob uuid; s timestamptz; e timestamptz; sb int; sc int; add int;
begin
  select org_a, org_b, starts_at, ends_at into bob, crl, s, e from tournament_matches where id = 1563;
  sb := contest_score_raw(bob, 'gialli', s, now()); sc := contest_score(crl, 'gialli', s, now() + interval '1 second');
  -- margine: quello che BOB può ancora fare fino alla fine al suo ritmo, più 30
  add := greatest(0, ceil(sb * (extract(epoch from e - s) / greatest(60, extract(epoch from now() - s)))) - sc + 30)::int;
  insert into admin_contest_bonus (org_id, kind, at, bonus, note) values (crl, 'gialli', now(), add, 'Finale torneo 392: margine (bonus admin)');
  raise notice 'ESITO adesso BOB % - Croce Rosa % (bonus aggiunto %, BOB previsto a fine partita circa %)', sb,
    contest_score(crl, 'gialli', s, now() + interval '1 second'), add, ceil(sb * (extract(epoch from e - s) / greatest(60, extract(epoch from now() - s))));
end $$;

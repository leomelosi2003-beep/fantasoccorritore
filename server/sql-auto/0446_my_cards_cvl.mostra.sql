-- 0446: la vista my_cards per Croce Verde: quanto ci mette, quante righe, quante pronte nelle prime 1000 (limite del sito)
do $$ declare n int; p int; p1000 int; t0 timestamptz; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp();
  select count(*), count(*) filter (where state::text not in ('scaduta','in_servizio') and lent_to is null and (rest_until is null or rest_until <= now())) into n, p from my_cards;
  raise notice 'ESITO my_cards: % righe, pronte %, in % ms', n, p, round(extract(epoch from clock_timestamp()-t0)*1000);
  select count(*) filter (where state::text not in ('scaduta','in_servizio') and lent_to is null and (rest_until is null or rest_until <= now())) into p1000 from (select * from my_cards limit 1000) x;
  raise notice 'ESITO pronte nelle prime 1000 righe: %', p1000;
  reset role;
end $$;

-- 0452: my_cards lenta solo come utente del gioco: misura pezzo per pezzo + piano
select c.relname, c.reloptions, c.relrowsecurity from pg_class c where c.relname in ('my_cards','card_inventory','volunteers','card_loans');
select tablename, policyname, cmd, left(qual, 200) from pg_policies where tablename in ('card_inventory','volunteers','card_loans');
do $$ declare t0 timestamptz; n int; r text; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  set local statement_timeout = '50s';
  t0 := clock_timestamp(); perform my_org_id(); raise notice 'ESITO my_org_id: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  t0 := clock_timestamp(); select count(*) into n from my_cards where false; raise notice 'ESITO vuota: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  t0 := clock_timestamp(); select count(*) into n from (select * from my_cards limit 20) q; raise notice 'ESITO 20 righe: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  for r in explain select * from my_cards loop raise notice 'PIANO %', r; end loop;
  reset role;
end $$;

-- 0456: verifica my_cards_all per Croce Verde
do $$ declare j jsonb; t0 timestamptz; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp(); j := my_cards_all();
  raise notice 'ESITO my_cards_all: % carte in % ms', jsonb_array_length(j), round(extract(epoch from clock_timestamp()-t0)*1000);
  reset role;
end $$;

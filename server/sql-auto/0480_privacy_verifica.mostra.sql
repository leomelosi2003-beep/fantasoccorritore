-- 0480: verifica funzioni privacy (solo dimensioni e chiavi, nessun dato personale stampato)
do $$ declare j jsonb; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  j := my_data_export();
  raise notice 'ESITO export: % kB, sezioni: %', length(j::text) / 1024, (select string_agg(k, ', ') from jsonb_object_keys(j) k);
  raise notice 'ESITO stato: %', my_privacy_status();
  reset role;
end $$;
select jobname, schedule from cron.job where jobname = 'privacy-pulizia';

-- 0450: verifica indice e velocità di my_cards
select indexname, (select indisvalid from pg_index where indexrelid = ('public.' || indexname)::regclass) valido from pg_indexes where indexname = 'assignment_crew_card_idx';
select j.jobname, d.status, left(d.return_message, 120) from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname like 'indice-equipaggi%' order by d.start_time desc limit 4;
do $$ declare n int; p int; t0 timestamptz; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  set local statement_timeout = '60s';
  t0 := clock_timestamp();
  select count(*), count(*) filter (where state::text not in ('scaduta','in_servizio') and lent_to is null and (rest_until is null or rest_until <= now())) into n, p from my_cards;
  raise notice 'ESITO my_cards: % righe, pronte %, in % ms', n, p, round(extract(epoch from clock_timestamp()-t0)*1000);
  reset role;
end $$;

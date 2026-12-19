-- 0436: verifica classifica veloce e stagione
do $$ declare n int; t0 timestamptz; begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp();
  select count(*) into n from leaderboard_v2();
  raise notice 'ESITO leaderboard_v2: % righe in % ms', n, round(extract(epoch from clock_timestamp()-t0)*1000);
  reset role;
end $$;
select to_char(at at time zone 'Europe/Rome','HH24:MI:SS') copia_classifica from leaderboard_cache;
select jobname, status, to_char(start_time at time zone 'Europe/Rome','HH24:MI') ora, left(return_message, 80) msg from cron.job_run_details d join cron.job j on j.jobid = d.jobid
 where j.jobname in ('leaderboard-cache','cvl-davanti') order by start_time desc limit 6;
select name, points from season_board() order by points desc limit 3;

-- 0485: errori e lavori pesanti visti il 25/12:
--  - 'indice-equipaggi-fine' falliva ogni 5 minuti (cercava un job già tolto): rimosso.
--  - 'season-cache' impiega ~7,5 minuti ma partiva ogni 10 → quasi sempre acceso insieme al motore: ora ogni 30 minuti.
--  - snapshot delle classifiche (take_rank_snapshot, ~5 minuti) al massimo ogni ora.
do $$ declare j record; begin
  begin perform cron.unschedule('indice-equipaggi-fine'); exception when others then null; end;
  begin perform cron.unschedule('indice-equipaggi'); exception when others then null; end;
  for j in select jobid from cron.job where jobname = 'season-cache' loop perform cron.alter_job(j.jobid, schedule := '*/30 * * * *'); end loop;
  for j in select jobid, schedule from cron.job where command ilike '%take_rank_snapshot%' loop
    if j.schedule not like '0 %' and j.schedule not like '% % * * *' or j.schedule like '*/%' then perform cron.alter_job(j.jobid, schedule := '7 * * * *'); end if;
  end loop;
  raise notice 'ESITO %', (select string_agg(jobname || ' [' || schedule || ']', ', ' order by jobname) from cron.job);
end $$;

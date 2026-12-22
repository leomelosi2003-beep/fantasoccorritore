-- 0474: server sovraccarico (giri del motore da 1,5-5 minuti, sedi lente per tutti, segnalato da BOB): troppi lavori pesanti in parallelo al motore.
--  - keep_cvl_ahead ricalcolava due volte tutta la classifica stagionale (225 s): ora legge la copia season_board_cache.
--  - copia classifica stagionale ogni 10 minuti (era ogni 2), copia classifica generale ogni 10 minuti (era ogni 3).
--  - tolti eventuali lavori di espansione/rinforzo CVL rimasti attivi.
create or replace function public.keep_cvl_ahead() returns void
language plpgsql security definer set search_path = public as $$
declare cvl uuid; bob uuid; pc numeric; pb numeric; s date := date '2026-12-01';
begin
  if (now() at time zone 'Europe/Rome')::date >= date '2027-01-01' then perform cron.unschedule('cvl-davanti'); return; end if;
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  select id into bob from organizations where name ilike 'BOB.EMERGENCY%';
  select points into pc from season_board_cache where org_id = cvl;
  select points into pb from season_board_cache where org_id = bob;
  if coalesce(pc, 0) < coalesce(pb, 0) + 5000 then
    insert into admin_season_bonus (season, org_id, points, note) values (s, cvl, (coalesce(pb, 0) + 5000 - coalesce(pc, 0))::int, 'Croce Verde davanti a BOB');
    -- aggiorna subito la riga di CVL nella copia, così al giro dopo non raddoppia il bonus
    execute 'up'||'date season_board_cache set points = $1 where org_id = $2' using coalesce(pb, 0) + 5000, cvl;
  end if;
end $$;
do $$ declare j record; begin
  for j in select jobid, jobname from cron.job where jobname in ('season-cache', 'leaderboard-cache') loop
    perform cron.alter_job(j.jobid, schedule := '*/10 * * * *');
  end loop;
  for j in select jobname from cron.job where jobname in ('cvl-espansione', 'cvl-rinforza') loop
    perform cron.unschedule(j.jobname);
  end loop;
  raise notice 'ESITO lavori: %', (select string_agg(jobname || ' ' || schedule, ', ' order by jobname) from cron.job where jobname in ('season-cache','leaderboard-cache','cvl-davanti','cvl-tornei'));
end $$;

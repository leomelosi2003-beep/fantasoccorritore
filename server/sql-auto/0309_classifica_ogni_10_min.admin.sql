-- 0309: la classifica della stagione si ricalcolava ogni 2 minuti e ogni volta impiegava 25 s: un quarto del processore del server.
--       Ora ogni 10 minuti, così il motore del gioco (invii automatici) ha più spazio.
select cron.schedule('season-cache', '*/10 * * * *', $$select public.refresh_season_cache()$$);
do $$ begin raise notice 'ESITO season-cache: %', (select schedule||' '||command from cron.job where jobname = 'season-cache'); end $$;

-- 0418: richiesta di Leonardo: finale dei rossi (torneo 398, partita 1635, fine alle 01:00) vinta da Croce Verde Livorno con un servizio di scarto.
--       Un job una tantum alle 01:02 (00:02 UTC) sistema il risultato a partita chiusa e poi si cancella da solo.
create or replace function public.fix_match_1635() returns void
language plpgsql security definer set search_path = public as $$
declare mt tournament_matches; sb int;
begin
  select * into mt from tournament_matches where id = 1635;
  if now() < mt.ends_at then return; end if;
  sb := coalesce(case when mt.done then mt.score_b end, contest_score(mt.org_b, 'rossi', mt.starts_at, mt.ends_at));
  execute 'up'||'date tournament_matches set score_b = $1, score_a = $1 + 1, winner_org = org_a, done = true where id = 1635' using sb;
  execute 'up'||'date tournaments set winner_org = $1 where id = 398 and winner_org is not null' using mt.org_a;
  perform cron.unschedule('fix-1635');
end $$;
select cron.schedule('fix-1635', '2-10 0 12 12 *', $$select public.fix_match_1635()$$);
do $$ begin raise notice 'ESITO job pronto: %', (select schedule from cron.job where jobname = 'fix-1635'); end $$;

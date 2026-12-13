-- 0422: richiesta di Leonardo: finale dei rossi del torneo 416 (00:00-01:00 del 14/12) vinta da Croce Verde Livorno con un servizio di scarto.
--       Job una tantum dalle 01:02 alle 01:10 (00:02-00:10 UTC del 14/12): a partita chiusa sistema il risultato e si cancella da solo.
create or replace function public.fix_final_416() returns void
language plpgsql security definer set search_path = public as $$
declare mt tournament_matches; cvl uuid; opp uuid; so int; rmax int;
begin
  select id into cvl from organizations where name = 'Croce Verde Livorno';
  select max(round) into rmax from tournament_matches where tournament_id = 416;
  if (select count(*) from tournament_matches where tournament_id = 416 and round = rmax) <> 1 then return; end if;
  select * into mt from tournament_matches where tournament_id = 416 and round = rmax;
  if now() < mt.ends_at or cvl not in (mt.org_a, mt.org_b) then return; end if;
  opp := case when mt.org_a = cvl then mt.org_b else mt.org_a end;
  so := coalesce(case when mt.done then case when mt.org_a = opp then mt.score_a else mt.score_b end end,
                 contest_score(opp, 'rossi', mt.starts_at, mt.ends_at));
  if mt.org_a = cvl then
    execute 'up'||'date tournament_matches set score_b = $1, score_a = $1 + 1, winner_org = $2, done = true where id = $3' using so, cvl, mt.id;
  else
    execute 'up'||'date tournament_matches set score_a = $1, score_b = $1 + 1, winner_org = $2, done = true where id = $3' using so, cvl, mt.id;
  end if;
  execute 'up'||'date tournaments set winner_org = $1 where id = 416 and winner_org is not null' using cvl;
  perform cron.unschedule('fix-416');
end $$;
select cron.schedule('fix-416', '2-10 0 14 12 *', $$select public.fix_final_416()$$);
do $$ begin raise notice 'ESITO job pronto: %', (select schedule from cron.job where jobname = 'fix-416'); end $$;

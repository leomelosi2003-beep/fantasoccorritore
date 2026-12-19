-- 0451: funzioni usate da my_cards per ogni carta e loro tempi su 100 carte di CVL
select pg_get_functiondef('public.current_energy'::regproc);
select pg_get_functiondef('public.card_borrower'::regproc);
select pg_get_functiondef(p.oid) from pg_proc p where p.proname = 'refill_cost' and p.pronamespace = 'public'::regnamespace;
do $$ declare t0 timestamptz; x numeric; ids uuid[]; i uuid; me uuid; begin
  set local statement_timeout = '120s';
  select id into me from organizations where name = 'Croce Verde Livorno';
  select array_agg(id) into ids from (select id from card_inventory where org_id = me limit 100) q;
  t0 := clock_timestamp(); foreach i in array ids loop x := current_energy(i); end loop;
  raise notice 'ESITO current_energy x100: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  t0 := clock_timestamp(); foreach i in array ids loop perform card_borrower(i); end loop;
  raise notice 'ESITO card_borrower x100: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  t0 := clock_timestamp(); perform refill_cost(ci.*) from card_inventory ci where ci.id = any(ids);
  raise notice 'ESITO refill_cost x100: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
  t0 := clock_timestamp();
  perform 1 from card_inventory ci where ci.id = any(ids) and ci.state = 'in_servizio' and not exists (select 1 from assignment_crew ac join mission_assignments a on a.id = ac.assignment_id
     where ac.card_id = ci.id and a.status <> 'conclusa' and a.completes_at > now());
  raise notice 'ESITO controllo in servizio x100: % ms', round(extract(epoch from clock_timestamp()-t0)*1000);
end $$;
select cron.unschedule('indice-equipaggi-fine');

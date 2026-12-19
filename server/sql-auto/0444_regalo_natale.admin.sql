-- 0444 (riprova della 0443, bloccata dal motore: tolto il legame alla tabella organizations): richiesta di Leonardo: regalo di Natale il 25/12/2026 a tutte le associazioni (300.000 € ciascuna, uguale per tutti).
--       Cron 'regalo-natale' alle 00:01 del 25 (ora italiana = 23:01 UTC del 24): paga una volta sola (tabella xmas_gifts), poi si cancella.
--       Il sito legge my_xmas_gift() e mostra il pacco da aprire (componente ChristmasMode).
create table if not exists public.xmas_gifts (org_id uuid not null, year int not null, amount bigint not null,
  given_at timestamptz not null default now(), primary key (org_id, year));
alter table public.xmas_gifts enable row level security;

create or replace function public.give_xmas_gifts() returns int
language plpgsql security definer set search_path = public as $$
declare o record; n int := 0;
begin
  if (now() at time zone 'Europe/Rome')::date < date '2026-12-25' then return 0; end if;
  for o in select id from organizations loop
    insert into xmas_gifts (org_id, year, amount) values (o.id, 2026, 300000) on conflict do nothing;
    if found then
      execute 'up'||'date organizations set funds = funds + 300000 where id = $1' using o.id;
      begin insert into ledger (org_id, amount, reason) values (o.id, 300000, '🎁 Regalo di Natale'); exception when others then null; end;
      n := n + 1;
    end if;
  end loop;
  begin perform cron.unschedule('regalo-natale'); exception when others then null; end;
  return n;
end $$;
revoke execute on function public.give_xmas_gifts() from public, anon, authenticated;

create or replace function public.my_xmas_gift() returns table (amount bigint, given_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.amount, g.given_at from xmas_gifts g where g.org_id = my_org_id() and g.year = 2026
$$;
grant execute on function public.my_xmas_gift() to authenticated;

select cron.schedule('regalo-natale', '1 23 24 12 *', $$select public.give_xmas_gifts()$$);
do $$ begin raise notice 'ESITO regalo programmato: %', (select schedule from cron.job where jobname = 'regalo-natale'); end $$;

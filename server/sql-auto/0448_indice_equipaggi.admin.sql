-- 0448: "non ho nessun volontario disponibile": la vista my_cards cerca i turni di ogni carta in assignment_crew (4,9 milioni di righe)
--       per card_id, ma l'indice c'era solo su (assignment_id, card_id) → lettura completa per ogni carta → oltre il tempo massimo → nel sito
--       l'elenco dei volontari arrivava vuoto. Indice su card_id creato "concurrently" (senza bloccare il gioco) da un job pg_cron,
--       che si toglie da solo quando l'indice è pronto.
create or replace function public.build_crew_card_index() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from pg_indexes where indexname = 'assignment_crew_card_idx')
     and (select indisvalid from pg_index where indexrelid = 'public.assignment_crew_card_idx'::regclass) then
    perform cron.unschedule('indice-equipaggi');
  end if;
end $$;
select cron.schedule('indice-equipaggi', '* * * * *', $$create index concurrently if not exists assignment_crew_card_idx on public.assignment_crew (card_id)$$);
select cron.schedule('indice-equipaggi-fine', '*/5 * * * *', $$select public.build_crew_card_index()$$);
do $$ begin raise notice 'ESITO job pronti'; end $$;

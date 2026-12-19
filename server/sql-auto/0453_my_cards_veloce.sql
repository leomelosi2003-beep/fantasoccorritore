-- 0453: "non ho nessun volontario disponibile": la vista my_cards andava oltre il tempo massimo (oltre 60 s per Croce Verde) e il sito
--       riceveva un elenco vuoto. Per ogni carta "in servizio" rileggeva tutti i servizi in corso. Ora i servizi in corso e l'associazione
--       si calcolano una volta sola (CTE materializzate). Stesse colonne, stesso risultato.
do $do$
declare src text; nsrc text;
begin
  src := pg_get_viewdef('public.my_cards'::regclass, true);
  nsrc := regexp_replace(src,
    $r$NOT \(EXISTS \(\s*SELECT 1\s+FROM assignment_crew ac\s+JOIN mission_assignments a ON a\.id = ac\.assignment_id\s+WHERE ac\.card_id = ci\.id AND a\.status <> 'conclusa'::assignment_status AND a\.completes_at > now\(\)\)\)$r$,
    $r$NOT (ci.id IN ( SELECT act_.card_id FROM act_))$r$);
  if nsrc = src then raise exception 'ESITO patch servizi in corso non applicata'; end if;
  src := nsrc;
  nsrc := regexp_replace(src, $r$FROM \( SELECT my_org_id\(\) AS me\) me_,$r$, 'FROM me_,');
  if nsrc = src then raise exception 'ESITO patch associazione non applicata'; end if;
  nsrc := 'WITH me_ AS MATERIALIZED ( SELECT my_org_id() AS me), act_ AS MATERIALIZED ( SELECT ac.card_id FROM assignment_crew ac JOIN mission_assignments a ON a.id = ac.assignment_id'
       || ' WHERE a.status <> ''conclusa''::assignment_status AND a.completes_at > now()) ' || nsrc;
  execute 'create or replace view public.my_cards as ' || nsrc;
  raise notice 'ESITO vista my_cards riscritta';
end $do$;

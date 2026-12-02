-- 0365: con l'invio automatico nuovo (0359) i servizi rossi e gialli venivano SEMPRE prima di tutti i verdi: le associazioni grandi
--       finivano i mezzi sui rossi/gialli e non facevano più nessun verde (es. torneo dei verdi: 0 per BOB e Croce Rosa).
--       Ora l'ordine è per anzianità del servizio, con un vantaggio di 5 minuti ai rossi e 2 ai gialli (come prima la distanza:
--       -3 km rossi, -1 km gialli). Le corse sul secondo mezzo di un rosso restano per prime.
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.auto_dispatch_org(uuid)'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src,
    'for cm in select ca.id, min(ca.prio) prio, bool_or(ca.steal) steal from _auto_cand ca where ca.rid = v_rid group by ca.id order by 2, random() loop',
    'for cm in select ca.id, min(ca.prio) prio, bool_or(ca.steal) steal from _auto_cand ca join missions mo on mo.id = ca.id where ca.rid = v_rid group by ca.id, mo.opens_at
                order by (min(ca.prio) < 0) desc, mo.opens_at - case min(ca.prio) when 0 then interval ''5 minutes'' when 1 then interval ''2 minutes'' else interval ''0'' end, random() loop');
  if new_src = src then raise exception 'ESITO patch non applicata'; end if;
  execute new_src;
  raise notice 'ESITO invio automatico: verdi di nuovo serviti';
end $$;

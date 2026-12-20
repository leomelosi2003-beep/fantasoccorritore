-- 0458: sito e sedi "ferme": nel motore la fase automediche (auto_medical per ogni associazione) durava 5-8 minuti e bloccava tutto il giro
--       (nessun invio automatico per tutto quel tempo). Ora ogni fase per-associazione ha un tempo massimo per giro
--       (automediche 20 s, invio 40 s; l'ordine è casuale, quindi al giro dopo tocca alle altre) e le associazioni lente finiscono in tick_log
--       come 'medical <id>' / 'dispatch <id>' per trovare la causa.
do $do$
declare src text; nsrc text;
begin
  src := replace(pg_get_functiondef('public.game_tick()'::regprocedure), E'\r\n', E'\n');
  nsrc := replace(src, 'declare r record; o record; v_last timestamptz; t0 timestamptz; ms int;',
                       'declare r record; o record; v_last timestamptz; t0 timestamptz; t1 timestamptz; ms int; oms int;');
  nsrc := replace(nsrc, $q$          perform public.run_tick_org('medical', o.id);
          commit;$q$, $q$          t1 := clock_timestamp();
          perform public.run_tick_org('medical', o.id);
          oms := round(extract(epoch from clock_timestamp() - t1) * 1000);
          if oms >= 3000 then insert into public.tick_log (task, ms) values ('medical ' || o.id, oms); end if;
          commit;
          exit when clock_timestamp() - t0 > interval '20 seconds';$q$);
  nsrc := replace(nsrc, $q$          perform public.run_tick_org('dispatch', o.id);
          commit;$q$, $q$          t1 := clock_timestamp();
          perform public.run_tick_org('dispatch', o.id);
          oms := round(extract(epoch from clock_timestamp() - t1) * 1000);
          if oms >= 3000 then insert into public.tick_log (task, ms) values ('dispatch ' || o.id, oms); end if;
          commit;
          exit when clock_timestamp() - t0 > interval '40 seconds';$q$);
  if (length(nsrc) - length(replace(nsrc, 'exit when clock_timestamp() - t0', ''))) / length('exit when clock_timestamp() - t0') <> 2
     or position('oms int' in nsrc) = 0 then
    raise exception 'ESITO patch non applicata';
  end if;
  execute nsrc;
  raise notice 'ESITO game_tick con tempo massimo per fase';
end $do$;

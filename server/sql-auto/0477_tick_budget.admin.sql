-- 0477: server con 1 sola CPU, motore ancora a 45-145 s per giro: tempo massimo per giro più corto per invio automatico (40 → 25 s)
--       e automediche (20 → 12 s). Le associazioni sono in ordine casuale, quindi al giro dopo tocca alle altre: giri più brevi = tutti partono prima.
do $do$
declare src text; nsrc text;
begin
  src := replace(pg_get_functiondef('public.game_tick()'::regprocedure), E'\r\n', E'\n');
  nsrc := replace(src, $q$exit when clock_timestamp() - t0 > interval '40 seconds';$q$, $q$exit when clock_timestamp() - t0 > interval '25 seconds';$q$);
  nsrc := replace(nsrc, $q$exit when clock_timestamp() - t0 > interval '20 seconds';$q$, $q$exit when clock_timestamp() - t0 > interval '12 seconds';$q$);
  if position($q$interval '25 seconds'$q$ in nsrc) = 0 or position($q$interval '12 seconds'$q$ in nsrc) = 0 then raise exception 'ESITO patch non applicata'; end if;
  execute nsrc;
  raise notice 'ESITO tempi massimi ridotti';
end $do$;

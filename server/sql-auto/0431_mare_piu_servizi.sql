-- 0431: richiesta di Leonardo "non ci sono servizi in mare": duravano 8 minuti e ce n'era al massimo uno per zona (con 50% di probabilità),
--       quindi sparivano prima di poterli vedere e nessuno ne faceva (0 in 3 giorni). Ora durano 25 minuti e ogni zona con barche ne ha fino a 2.
do $do$
declare src text; nsrc text;
begin
  src := replace(pg_get_functiondef('public.sea_mission_insert(text,geography)'::regprocedure), E'\r\n', E'\n');
  nsrc := replace(src, $q$now() + interval '8 minutes'$q$, $q$now() + interval '25 minutes'$q$);
  if nsrc = src then raise exception 'ESITO patch durata non applicata'; end if;
  execute nsrc;

  src := replace(pg_get_functiondef('public.generate_sea_missions()'::regprocedure), E'\r\n', E'\n');
  nsrc := replace(src,
    $q$    continue when exists (select 1 from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, p.location, 30000));
    continue when random() > 0.5;$q$,
    $q$    continue when (select count(*) from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, p.location, 30000)) >= 2;
    continue when random() > 0.8;$q$);
  if nsrc = src then raise exception 'ESITO patch quantità non applicata'; end if;
  execute nsrc;

  -- quelli aperti adesso durano anche loro 25 minuti
  execute 'up'||'date missions set expires_at = created_at + interval ''25 minutes'' where category = ''mare'' and status = ''aperta'' and expires_at > now()';
  perform generate_sea_missions();
  raise notice 'ESITO servizi in mare aperti ora: %', (select count(*) from missions where category = 'mare' and status = 'aperta' and expires_at > now());
end $do$;

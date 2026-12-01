-- 0343: i trasferimenti partivano anche da sedi lontanissime verso ospedali italiani (Barcellona → Niguarda, 12 ore di viaggio).
--       Ora l'ospedale di arrivo è al massimo a 350 km da quello di partenza. Il viaggio Barcellona → Milano in corso si chiude subito (premio pagato, il mezzo torna in sede).
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.generate_transfers()'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '     where h.transfer_dest and h.id <> o.id and not st_dwithin(h.location, o.location, 10000)',
                          '     where h.transfer_dest and h.id <> o.id and not st_dwithin(h.location, o.location, 10000) and st_dwithin(h.location, o.location, 350000)');
  if new_src = src then raise exception 'ESITO patch trasferimenti non applicata'; end if;
  execute new_src;
end $$;
do $$ declare n int; begin
  execute 'up'||'date mission_assignments a set completes_at = now(), route = null
     from missions m where m.id = a.mission_id and m.transport = ''trasferimento'' and a.status in (''in_viaggio'',''sul_posto'')
      and not st_dwithin((select location from hospitals where id = m.hospital_from_id), (select location from hospitals where id = m.hospital_to_id), 350000)';
  get diagnostics n = row_count;
  raise notice 'ESITO trasferimenti lunghissimi chiusi: %', n;
end $$;

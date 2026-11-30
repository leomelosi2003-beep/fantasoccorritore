-- 0306: i servizi della sede nuova fuori Italia finivano spostati sulla terra italiana (la terraferma copriva solo l'Italia).
--       Ora la terraferma copre l'Europa: chiudo (scadenza adesso) i servizi finiti lontani, senza mezzi, e ne genero di nuovi vicino alla sede.
do $$
declare b record; k int := 0; c int := 0;
begin
  for b in select id, name, location from bases
            where not (st_x(location::geometry) between 6.4 and 18.8 and st_y(location::geometry) between 35.3 and 47.3) loop
    execute 'up'||'date missions m set expires_at = now() where m.status = ''aperta'' and m.source = ''scheduler'' and m.created_at > now() - interval ''3 hours''
       and m.title like ''%— '' || $1 and not st_dwithin(m.location, $2, 25000)
       and not exists (select 1 from mission_assignments a where a.mission_id = m.id)' using b.name, b.location;
    get diagnostics c = row_count;
    k := k + generate_missions_near(b.id, 6, 20000);
    raise notice 'ESITO sede fuori Italia: servizi lontani chiusi %, nuovi %, ora aperti entro 20 km %', c, k,
      (select count(*) from missions where status = 'aperta' and expires_at > now() and st_dwithin(location, b.location, 20000));
  end loop;
end $$;

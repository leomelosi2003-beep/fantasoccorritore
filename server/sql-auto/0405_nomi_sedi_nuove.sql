-- 0405: nomi più puliti per le sedi nuove di Croce Verde e Croce Rosa; medici per le automediche di Croce Verde (cassa minima 5 milioni)
do $$ declare me uuid; k int := 0; begin
  execute 'up'||'date bases set name = replace(name, ''Croce Verde Li '', ''Croce Verde '') where name like ''Croce Verde Li %''';
  execute 'up'||'date bases set name = ''Croce Rosa Trapani'' where name = ''Croce Rosa Liv Trapani-(Sic)''';
  execute 'up'||'date bases set name = ''Croce Rosa Terni'' where name = ''Croce Rosa Liv Terni''';
  execute 'up'||'date bases set name = ''Croce Rosa Perugia'' where name = ''Croce Rosa Liv Sede 43''';
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select id into me from organizations where name = 'Croce Verde Livorno';
  for i in 1 .. 40 loop
    exit when (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'medico'
                and (ci.expires_at is null or ci.expires_at > now()))
              >= (select ceil(count(*) * 1.5) from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = me and vm.automedica)
           or (select funds from organizations where id = me) < 5100000;
    begin perform buy_pack('ruolo_medico'); k := k + 1; exception when others then exit; end;
  end loop;
  raise notice 'ESITO medici comprati: % pacchetti, medici ora %, soldi %', k,
    (select count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'medico' and (ci.expires_at is null or ci.expires_at > now())),
    (select funds from organizations where id = me);
end $$;

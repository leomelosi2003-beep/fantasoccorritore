-- 0326: richiesta di Leonardo: 12 M-Sprinterix con kit Top (allestimento Orionis) in ogni sede del sud di Croce Verde Livorno
--       che ha posto (l'acquisto dal sito si era fermato). Comprati con buy_vehicle a nome suo: i soldi vengono scalati normalmente.
do $$
declare b record; i int; n int; tot int := 0; spent bigint; f0 bigint; cs text; city text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select funds into f0 from organizations where name = 'Croce Verde Livorno';
  for b in select bb.id, bb.name, bb.vehicle_capacity cap,
                  (select count(*) from vehicles v left join vehicle_models vm on vm.id = v.model_id where v.base_id = bb.id and not coalesce(vm.boat, false)) used
             from bases bb join organizations o on o.id = bb.org_id
            where o.name = 'Croce Verde Livorno' and st_y(bb.location::geometry) < 41.5 and st_x(bb.location::geometry) > 12.5
            order by st_y(bb.location::geometry) loop
    n := least(12, b.cap - b.used);
    if n <= 0 then raise notice 'ESITO % piena, saltata', b.name; continue; end if;
    city := left(initcap(trim(regexp_replace(b.name, '^(sede|Sede)\s+', ''))), 12);
    for i in 1 .. n loop
      cs := 'CVL ' || city || ' ' || i;
      while exists (select 1 from vehicles where lower(call_sign) = lower(cs)) loop cs := cs || 'b'; end loop;
      perform buy_vehicle('8ddb0763-ba51-404c-b61b-0f0f11a06583', 'c7e3717c-2f81-469b-a034-667cbf2b05e9', b.id, left(cs, 20),
        array['lt15','barella_auto','borsoni','spinale','collari','ked','cucchiaio','steccobende','spinale_ped','materasso','massaggiatore']);
      tot := tot + 1;
    end loop;
    raise notice 'ESITO % : % mezzi', b.name, n;
  end loop;
  select f0 - funds into spent from organizations where name = 'Croce Verde Livorno';
  raise notice 'ESITO totale % mezzi, spesi % euro', tot, spent;
end $$;

-- 0394: richiesta di Leonardo: migliorie nelle sedi più attive di Croce Verde Livorno (pagate coi suoi soldi, cassa minima 20 milioni)
do $$
declare me uuid; f0 bigint; b record; kd text; lv int; n int := 0; e text; done_list text := '';
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  for b in select bb.id, bb.name from bases bb where bb.org_id = me
            order by (select count(*) from mission_assignments a where a.base_id = bb.id and a.assigned_at > now() - interval '12 hours') desc limit 10 loop
    foreach kd in array array['radio', 'volontari', 'officina', 'caldaia'] loop
      for lv in 1 .. 3 loop
        exit when coalesce((select level from base_perks where base_id = b.id and kind = kd), 0) >= 3;
        exit when (select funds from organizations where id = me) < 20000000;
        begin perform buy_base_perk(b.id, kd); n := n + 1;
        exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO % %: %', b.name, kd, e; exit; end;
      end loop;
    end loop;
    done_list := done_list || b.name || ' [' || coalesce((select string_agg(kind || ' ' || level, ', ' order by kind) from base_perks where base_id = b.id), '-') || ']; ';
  end loop;
  raise notice 'ESITO migliorie comprate %, spesi % €, soldi rimasti %', n, f0 - (select funds from organizations where id = me), (select funds from organizations where id = me);
  raise notice 'ESITO sedi: %', done_list;
end $$;

-- 0400: Croce Verde Livorno ha 84 automediche ma solo 42 medici (1 pronto): metà delle automediche non poteva mai partire.
--       Compro pacchetti di medici (coi suoi soldi, cassa minima 20 milioni) fino a circa 1,5 medici per automedica.
do $$
declare me uuid; f0 bigint; k int := 0; e text; med int; target int;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  select id, funds into me, f0 from organizations where name = 'Croce Verde Livorno';
  select ceil(count(*) * 1.5) into target from vehicles v join vehicle_models vm on vm.id = v.model_id where v.org_id = me and vm.automedica;
  for i in 1 .. 40 loop
    select count(*) into med from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
     where ci.org_id = me and coalesce(ci.role_override, vo.role) = 'medico' and (ci.expires_at is null or ci.expires_at > now());
    exit when med >= target or (select funds from organizations where id = me) < 20000000;
    begin perform buy_pack('ruolo_medico'); k := k + 1;
    exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO stop: %', e; exit; end;
  end loop;
  raise notice 'ESITO pacchetti medici %, spesi % €, medici ora %, obiettivo %, soldi %', k, f0 - (select funds from organizations where id = me), med, target, (select funds from organizations where id = me);
end $$;

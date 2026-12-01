\pset pager off
\pset format unaligned
do $$
declare o uuid; v uuid; mm record; cards uuid[]; e text; ok int := 0;
begin
  select org_id into o from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
  select id into v from vehicles where base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and status = 'disponibile' limit 1;
  select array_agg(id) into cards from (
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista' limit 1)
    union all
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato' limit 2)) x;
  for mm in select m.id, m.category, m.code from missions m, bases b where b.id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and m.status in ('aperta','completa','in_corso')
     and st_dwithin(m.location, b.location, 20000) order by st_distance(m.location, b.location) loop
    begin
      perform claim_mission_as(o, mm.id, v, cards);
      raise notice 'ESITO % %: riuscito', mm.category, mm.code; ok := ok + 1;
      exit;
    exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO % %: %', mm.category, mm.code, e;
    end;
  end loop;
  raise notice 'ESITO auto_base_ids contiene Barcellona: %, auto attiva org: %', (select '2f453c1b-51c6-4148-bbb8-e90db3742fd9'::uuid = any(auto_base_ids) from organizations where id = o),
    (select auto_paid_until::text from organizations where id = o);
  raise exception 'annullo la prova';
end $$;

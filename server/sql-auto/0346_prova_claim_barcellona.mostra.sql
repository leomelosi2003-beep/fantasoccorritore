\pset pager off
\pset format unaligned
select string_agg(e.enumlabel, ',') stati_carte from pg_enum e join pg_type t on t.oid = e.enumtypid where t.typname = 'card_state';
do $$
declare o uuid; v uuid; mm uuid; cards uuid[]; e text;
begin
  select org_id into o from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9';
  select id into v from vehicles where base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and status = 'disponibile' limit 1;
  select m.id into mm from missions m, bases b where b.id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and m.status = 'aperta' and m.expires_at > now()
     and m.category = 'emergenza_118' and st_dwithin(m.location, b.location, 20000) order by st_distance(m.location, b.location) limit 1;
  select array_agg(id) into cards from (
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state::text not in ('in_servizio','riposo','ferito','prestito','venduta') and coalesce(ci.role_override, vo.role) = 'autista' limit 1)
    union all
    (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state::text not in ('in_servizio','riposo','ferito','prestito','venduta') and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato' limit 2)) x;
  raise notice 'ESITO veicolo % missione % carte %', v is not null, mm is not null, coalesce(array_length(cards, 1), 0);
  begin
    perform claim_mission_as(o, mm, v, cards);
    raise notice 'ESITO claim riuscito';
  exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO claim errore: %', e;
  end;
  raise exception 'annullo la prova';
end $$;

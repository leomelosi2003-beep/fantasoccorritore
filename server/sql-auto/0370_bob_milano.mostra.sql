\pset pager off
\pset format unaligned
select b.name, b.id, b.built_at::date,
  (select string_agg(v.status::text||':'||c, ',') from (select status, count(*) c from vehicles v where v.base_id = b.id group by status) v) mezzi,
  (select string_agg(distinct vm.name || case when vm.transfer_only then '(passo lungo)' else '' end, ',') from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id) modelli,
  coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni, b.id = any(o.auto_base_ids) aperta_ora,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000)) servizi_20km,
  (select count(*) from hospitals h where st_dwithin(h.location, b.location, 40000)) osp_40km,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '6 hours') invii_6h
from bases b join organizations o on o.id = b.org_id where o.name ilike 'BOB%' and b.name ilike '%milan%';
do $$
declare bb record; o uuid; v uuid; mm record; cards uuid[]; e text;
begin
  for bb in select b.id, b.name from bases b join organizations oo on oo.id = b.org_id where oo.name ilike 'BOB%' and b.name ilike '%milan%' loop
    select org_id into o from bases where id = bb.id;
    select id into v from vehicles where base_id = bb.id and status = 'disponibile' limit 1;
    if v is null then raise notice 'ESITO %: nessun mezzo disponibile', bb.name; continue; end if;
    select array_agg(id) into cards from (
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista' limit 1)
      union all
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = o and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato' limit 2)) x;
    for mm in select m.id, m.category, m.code from missions m, bases b where b.id = bb.id and m.status = 'aperta' and m.expires_at > now()
       and st_dwithin(m.location, b.location, 20000) order by st_distance(m.location, b.location) limit 6 loop
      begin
        perform claim_mission_as(o, mm.id, v, cards);
        raise notice 'ESITO % % %: riuscito', bb.name, mm.category, mm.code; exit;
      exception when others then get stacked diagnostics e = message_text; raise notice 'ESITO % % %: %', bb.name, mm.category, mm.code, e;
      end;
    end loop;
  end loop;
  raise exception 'annullo la prova';
end $$;

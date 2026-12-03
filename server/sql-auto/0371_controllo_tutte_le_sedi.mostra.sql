\pset pager off
\pset format unaligned
create temp table _s as
select b.id, b.name, o.name org, o.id org_id, round(st_y(b.location::geometry)::numeric,2) lat, round(st_x(b.location::geometry)::numeric,2) lng,
  coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni, b.id = any(o.auto_base_ids) aperta,
  (select count(*) from vehicles v where v.base_id = b.id) mezzi,
  (select count(*) from vehicles v where v.base_id = b.id and v.status = 'disponibile') liberi,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000)) servizi,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '3 hours') invii_3h
from bases b join organizations o on o.id = b.org_id
where exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id and not vm.boat);
select 'TOTALE sedi con mezzi: '||count(*)||', aperte ora: '||count(*) filter (where aperta)||', con invii nelle ultime 3 ore: '||count(*) filter (where invii_3h > 0) from _s;
select 'SENZA TURNI (automatica spenta in quella sede): '||count(*)||' — '||coalesce(string_agg(org||' / '||name, '; '), '') from _s where turni = 0;
\echo ---- aperte, con mezzi liberi e servizi vicini, ma ZERO invii in 3 ore:
select org, name, lat, lng, mezzi, liberi, servizi, turni from _s where aperta and liberi > 0 and servizi > 0 and invii_3h = 0 order by org, name;
\echo ---- motivo (prova d'invio, poi annullata):
do $$
declare bb record; v uuid; mm record; cards uuid[]; e text; msgs text;
begin
  for bb in select * from _s where aperta and liberi > 0 and servizi > 0 and invii_3h = 0 limit 40 loop
    select id into v from vehicles where base_id = bb.id and status = 'disponibile' order by random() limit 1;
    select array_agg(id) into cards from (
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = bb.org_id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista' limit 1)
      union all
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = bb.org_id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato' limit 2)) x;
    msgs := '';
    for mm in select m.id, m.category, m.code from missions m, bases b where b.id = bb.id and m.status = 'aperta' and m.expires_at > now()
       and st_dwithin(m.location, b.location, 20000) order by st_distance(m.location, b.location) limit 4 loop
      begin
        perform claim_mission_as(bb.org_id, mm.id, v, cards);
        msgs := msgs || mm.code || ':OK '; exit;
      exception when others then get stacked diagnostics e = message_text; msgs := msgs || mm.code || ':' || left(e, 40) || ' ';
      end;
    end loop;
    raise notice 'ESITO % / %: %', bb.org, bb.name, msgs;
  end loop;
  raise exception 'fine prova (annullata)';
end $$;

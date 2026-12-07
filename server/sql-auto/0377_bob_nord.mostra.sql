\pset pager off
\pset format unaligned
create temp table _s as
select b.id, b.name, o.id org_id, coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni, b.id = any(o.auto_base_ids) aperta,
  (select count(*) from vehicles v where v.base_id = b.id and v.status = 'disponibile') liberi,
  (select count(*) from missions m where m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, b.location, 20000)) servizi,
  (select count(*) from mission_assignments a where a.base_id = b.id and a.assigned_at > now() - interval '3 hours') invii_3h,
  (select string_agg(distinct vm.name || case when v.converted_ordinaria then '(ord)' when vm.transfer_only and not v.long_emergency then '(passo lungo)' else '' end, ',') from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = b.id) modelli
from bases b join organizations o on o.id = b.org_id where o.name ilike 'BOB%' and (b.name ilike '%cremona%' or b.name ilike '%parma%' or b.name ilike '%verona%' or b.name ilike '%bologna%' or b.name ilike '%mi%lan%' or b.name ilike '%-mi%');
select name, turni, aperta, liberi, servizi, invii_3h, modelli from _s;
select 'auto org: enabled '||auto_enabled||' codici '||array_to_string(auto_codes, ',')||' pagato fino '||auto_paid_until::text||' max_km '||auto_max_km||' riserva '||auto_reserve||' sedi aperte '||cardinality(auto_base_ids) from organizations where name ilike 'BOB%';
do $$
declare bb record; v uuid; mm record; cards uuid[]; e text; msgs text;
begin
  for bb in select * from _s where liberi > 0 loop
    select id into v from vehicles where base_id = bb.id and status = 'disponibile' order by random() limit 1;
    select array_agg(id) into cards from (
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = bb.org_id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'autista' limit 1)
      union all
      (select ci.id from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id where ci.org_id = bb.org_id and ci.state = 'attiva' and coalesce(ci.role_override, vo.role) = 'soccorritore_avanzato' limit 2)) x;
    msgs := '';
    for mm in select m.id, m.code from missions m, bases b where b.id = bb.id and m.status = 'aperta' and m.expires_at > now()
       and st_dwithin(m.location, b.location, 20000) order by st_distance(m.location, b.location) limit 4 loop
      begin perform claim_mission_as(bb.org_id, mm.id, v, cards); msgs := msgs || mm.code || ':OK '; exit;
      exception when others then get stacked diagnostics e = message_text; msgs := msgs || mm.code || ':' || left(e, 50) || ' '; end;
    end loop;
    raise notice 'ESITO %: %', bb.name, msgs;
  end loop;
  raise exception 'fine prova (annullata)';
end $$;

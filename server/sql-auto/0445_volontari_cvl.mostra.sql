-- 0445: stato dei volontari di Croce Verde Livorno e carte ancora disponibili nei pacchetti
select coalesce(ci.role_override, vo.role)::text ruolo, ci.state::text stato, count(*) from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id
 join organizations o on o.id = ci.org_id where o.name = 'Croce Verde Livorno' and (ci.expires_at is null or ci.expires_at > now()) group by 1,2 order by 1,2;
select * from pack_role_availability();
select (select count(*) from vehicles v join organizations o on o.id = v.org_id where o.name = 'Croce Verde Livorno') mezzi,
  (select count(*) from vehicles v join organizations o on o.id = v.org_id where o.name = 'Croce Verde Livorno' and v.status = 'disponibile') mezzi_fermi;

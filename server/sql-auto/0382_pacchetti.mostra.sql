select code, name, price from pack_catalog order by price;
select coalesce(vo.role::text,'?') ruolo, count(*) totali, count(*) filter (where not exists (select 1 from card_inventory ci where ci.volunteer_id = vo.id and (ci.expires_at is null or ci.expires_at > now()))) liberi
  from volunteers vo group by 1 order by 1;

\pset pager off
\pset format unaligned
select ci.base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' a_barcellona, ci.state::text, coalesce(ci.role_override::text, vo.role::text) ruolo, count(*)
  from card_inventory ci left join volunteers vo on vo.id = ci.volunteer_id
 where ci.org_id = (select org_id from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9')
   and (ci.base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' or ci.base_id is null) group by 1,2,3 order by 1,2,3;
select count(distinct base_id) basi_con_carte, (select count(*) from bases where org_id = (select org_id from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9')) basi
  from card_inventory where org_id = (select org_id from bases where id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9');

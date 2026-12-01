\pset pager off
\pset format unaligned
select b.name, coalesce(ci.role_override, vo.role)::text ruolo, ci.state::text, count(*)
  from card_inventory ci join volunteers vo on vo.id = ci.volunteer_id join bases b on b.id = ci.base_id
 where b.id in ('2f453c1b-51c6-4148-bbb8-e90db3742fd9','68cffee9-79d7-4570-a47b-c3d56446581f') group by 1,2,3 order by 1,2,3;
select a.assigned_at::text, a.arrives_at::text, a.completes_at::text, fs_route_end(a.route, a.completes_at)::text fine_rotta, jsonb_array_length(a.route) punti,
  (select string_agg(x->>'label', ' > ') from jsonb_array_elements(a.route) x) etichette, a.hospital_id is not null osp, m.category, m.title
  from mission_assignments a join missions m on m.id = a.mission_id where a.base_id = '2f453c1b-51c6-4148-bbb8-e90db3742fd9' and a.status in ('in_viaggio','sul_posto');

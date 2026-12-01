select b.name, coalesce((select shifts from auto_shifts s where s.base_id = b.id), 0) turni, b.id = any(o.auto_base_ids) aperta_ora
  from bases b join organizations o on o.id = b.org_id where o.name = 'Croce Verde Livorno' and st_y(b.location::geometry) < 41.5 and st_x(b.location::geometry) > 12.5 order by 1;

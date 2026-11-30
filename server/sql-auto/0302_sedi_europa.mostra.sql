select case when st_x(b.location::geometry) between 6.4 and 18.8 and st_y(b.location::geometry) between 35.3 and 47.3 then 'italia' else 'fuori' end zona,
  count(*) sedi,
  sum((select count(*) from missions m where m.status in ('aperta','completa','in_corso') and m.category::text <> 'mare' and st_dwithin(m.location, b.location, 20000))) servizi_20km,
  sum((select count(*) from missions m where m.created_at > now() - interval '1 hour' and st_dwithin(m.location, b.location, 20000))) nati_ultima_ora
from bases b group by 1;

select 'sedi senza ospedale entro 40 km', count(*)::text from bases b where not exists (select 1 from hospitals h where st_dwithin(h.location, b.location, 40000))
union all select 'controllate', coalesce((select string_agg(found::text, ',') from hospital_sync), 'nessuna')
union all select 'ospedali esteri', (select count(*)::text from hospitals where region = 'Estero');

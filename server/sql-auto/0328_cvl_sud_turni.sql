-- 0328: le 11 sedi del sud dove sono arrivati i nuovi Sprinter non avevano turni dell'automatica: messi 8-24 (come Napoli)
do $$ declare b record; n int := 0;
begin
  perform set_config('request.jwt.claims', json_build_object('sub','b9b15433-82f3-4b53-a825-601807453b4c','role','authenticated')::text, true);
  for b in select bb.id from bases bb join organizations o on o.id = bb.org_id
            where o.name = 'Croce Verde Livorno' and st_y(bb.location::geometry) < 41.5 and st_x(bb.location::geometry) > 12.5
              and coalesce((select shifts from auto_shifts s where s.base_id = bb.id), 0) = 0 and bb.name not ilike 'PRO.CIV%' loop
    perform set_auto_shifts(b.id, 7); n := n + 1;
  end loop;
  raise notice 'ESITO turni 8-24 messi su % sedi', n;
end $$;

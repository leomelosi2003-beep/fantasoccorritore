\pset pager off
\pset format unaligned
with m as (
  select m.id, m.title, m.source, m.category::text cat, m.venue, m.status::text st, m.created_at,
    round(st_y(m.location::geometry)::numeric,4) lat, round(st_x(m.location::geometry)::numeric,4) lng,
    (select min(st_distance(s.location, m.location))::int from (select location from mission_spots union all select location from mission_spots_toscana union all select location from italy_spots) s where st_dwithin(s.location, m.location, 20000)) d_land,
    (select min(st_distance(w.location, m.location))::int from sea_waypoints w where st_dwithin(w.location, m.location, 20000)) d_sea
  from missions m where m.status in ('aperta','completa','in_corso') and m.category::text <> 'mare')
select left(title,45), source, cat, venue, st, lat, lng, d_land, d_sea from m where d_land is null or d_land > 1000 order by d_land desc nulls first limit 40;
select source, category::text, count(*) from missions where created_at > now() - interval '3 days' group by 1,2 order by 3 desc limit 20;
\d sea_waypoints
\d sea_spots

-- 0304: la terraferma ora copre tutta l'Europa (per le sedi fuori Italia)
drop table if exists public.land_parts_new; drop table if exists public.coast_lines_new;
create table public.land_parts_new as select st_subdivide(geom, 200) geom from public.land_polygons_eu;
create table public.coast_lines_new as select st_subdivide(st_boundary(geom), 200) geom from public.land_polygons_eu;
create index land_parts_new_geom_idx on public.land_parts_new using gist (geom);
create index coast_lines_new_geog_idx on public.coast_lines_new using gist ((geom::geography));
drop table public.land_parts; drop table public.coast_lines;
alter table public.land_parts_new rename to land_parts; alter table public.coast_lines_new rename to coast_lines;
alter index land_parts_new_geom_idx rename to land_parts_geom_idx; alter index coast_lines_new_geog_idx rename to coast_lines_geog_idx;
alter table public.land_parts enable row level security; alter table public.coast_lines enable row level security;
analyze public.land_parts; analyze public.coast_lines;
do $$ begin raise notice 'ESITO pezzi terra %, Livorno % mare % Parigi % Atlantico %', (select count(*) from land_parts),
  on_land(st_setsrid(st_makepoint(10.317, 43.55), 4326)::geography), on_land(st_setsrid(st_makepoint(10.23, 43.53), 4326)::geography),
  on_land(st_setsrid(st_makepoint(2.35, 48.86), 4326)::geography), on_land(st_setsrid(st_makepoint(-10, 45), 4326)::geography); end $$;

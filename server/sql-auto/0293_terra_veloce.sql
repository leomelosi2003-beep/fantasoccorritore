-- 0293: il controllo terraferma era lento (poligono dell'Italia intero ad ogni servizio): pezzi piccoli + linea di costa indicizzata
create table if not exists public.land_parts as select st_subdivide(geom, 200) geom from public.land_polygons;
create index if not exists land_parts_geom_idx on public.land_parts using gist (geom);
create table if not exists public.coast_lines as select st_subdivide(st_boundary(geom), 200) geom from public.land_polygons;
create index if not exists coast_lines_geog_idx on public.coast_lines using gist ((geom::geography));
alter table public.land_parts enable row level security;
alter table public.coast_lines enable row level security;
analyze public.land_parts; analyze public.coast_lines;

create or replace function public.on_land(g geography, margin int default 250) returns boolean
language sql stable set search_path = public, extensions as $$
  select exists (select 1 from land_parts l where st_intersects(l.geom, g::geometry))
     and (margin <= 0 or not exists (select 1 from coast_lines c where st_dwithin(c.geom::geography, g, margin)))
$$;

create or replace function public.snap_to_land(g geography) returns geography
language plpgsql stable set search_path = public, extensions as $$
declare cp geography; az float; c geography; i int;
begin
  if on_land(g) then return g; end if;
  select st_closestpoint(l.geom, g::geometry)::geography into cp
    from land_parts l order by l.geom <-> g::geometry limit 1;
  if cp is null then return g; end if;
  az := st_azimuth(g, cp);
  if az is not null then
    foreach i in array array[400, 800, 1500, 2500, 4000] loop
      c := st_project(cp, i, az);
      if on_land(c) then return c; end if;
    end loop;
  end if;
  for i in 1 .. 30 loop
    c := st_project(cp, 300 + random() * 4000, random() * 2 * pi());
    if on_land(c) then return c; end if;
  end loop;
  return cp;
end $$;

create or replace function public.missions_keep_on_land() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if new.location is null or new.category::text = 'mare' then return new; end if;
  if on_land(new.location) or near_known_place(new.location) then return new; end if;
  new.location := snap_to_land(new.location);
  return new;
end $$;

do $$ declare t0 timestamptz := clock_timestamp(); k int := 0; i int;
begin
  for i in 1 .. 200 loop
    if on_land(st_setsrid(st_makepoint(9 + random() * 3, 40 + random() * 4), 4326)::geography) then k := k + 1; end if;
  end loop;
  raise notice 'ESITO 200 controlli in % ms (a terra %), Livorno % / mare %', round(extract(epoch from clock_timestamp() - t0) * 1000), k,
    on_land(st_setsrid(st_makepoint(10.3170, 43.5500), 4326)::geography), on_land(st_setsrid(st_makepoint(10.2300, 43.5300), 4326)::geography);
end $$;

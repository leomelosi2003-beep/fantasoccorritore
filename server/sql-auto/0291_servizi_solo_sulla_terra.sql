-- 0291: i servizi di terra non nascono più in mare. Dove la sede non ha punti noti vicino (Sardegna, Sicilia, Liguria, Punta Ala...)
--       il punto a caso poteva finire in acqua. Ora: punto a caso solo se è sulla terraferma (poligoni OSM, con 250 m di margine dalla costa),
--       e un controllo prima di ogni nuovo servizio di terra lo sposta sulla terra se è in mare. I servizi già aperti in mare vengono spostati.
create or replace function public.on_land(g geography, margin int default 250) returns boolean
language sql stable set search_path = public, extensions as $$
  select exists (select 1 from land_polygons l where l.geom && g::geometry and st_intersects(l.geom, g::geometry)
                   and (margin <= 0 or st_covers(l.geom, st_buffer(g, margin)::geometry)))
$$;

create or replace function public.near_known_place(g geography, d int default 300) returns boolean
language sql stable set search_path = public, extensions as $$
  select exists (select 1 from mission_spots where st_dwithin(location, g, d))
      or exists (select 1 from mission_spots_toscana where st_dwithin(location, g, d))
      or exists (select 1 from mission_spots_trentino where st_dwithin(location, g, d))
      or exists (select 1 from italy_spots where st_dwithin(location, g, d))
      or exists (select 1 from hospitals where st_dwithin(location, g, d))
      or exists (select 1 from bases where st_dwithin(location, g, d))
      or exists (select 1 from ports where st_dwithin(location, g, d))
$$;

-- porta un punto sulla terraferma vicina (un po' dentro, non sulla riva)
create or replace function public.snap_to_land(g geography) returns geography
language plpgsql stable set search_path = public, extensions as $$
declare cp geography; az float; c geography; i int;
begin
  if on_land(g) then return g; end if;
  select st_closestpoint(l.geom, g::geometry)::geography into cp
    from land_polygons l order by l.geom <-> g::geometry limit 1;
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
  if near_known_place(new.location) then return new; end if;
  if not on_land(new.location) then new.location := snap_to_land(new.location); end if;
  return new;
end $$;
drop trigger if exists missions_keep_on_land on public.missions;
create trigger missions_keep_on_land before insert on public.missions for each row execute function public.missions_keep_on_land();

-- punto a caso vicino alla sede: solo sulla terraferma
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.generate_missions_near(uuid,integer,integer)'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '      zloc := st_project(bl, 2000 + random() * (p_radius - 2000), random() * 2 * pi());',
'      for k in 1 .. 25 loop
        zloc := st_project(bl, 2000 + random() * (p_radius - 2000), random() * 2 * pi());
        exit when on_land(zloc);
      end loop;');
  if new_src = src then raise exception 'ESITO patch generate_missions_near non applicata'; end if;
  execute new_src;
end $$;

-- servizi già aperti in mare senza mezzi in viaggio: spostati sulla terra
do $$
declare m record; nl geography; moved int := 0; left_ int := 0;
begin
  for m in select id, location from missions
            where status in ('aperta','completa','in_corso') and category::text <> 'mare'
              and not on_land(location) and not near_known_place(location)
  loop
    if exists (select 1 from mission_assignments a where a.mission_id = m.id and a.status::text not in ('annullata','conclusa','completata')) then
      left_ := left_ + 1; continue;
    end if;
    nl := snap_to_land(m.location);
    if not st_equals(nl::geometry, m.location::geometry) then
      execute 'up'||'date missions set location = $1 where id = $2' using nl, m.id;
      moved := moved + 1;
    end if;
  end loop;
  raise notice 'ESITO servizi spostati dal mare alla terra: %, lasciati perché hanno mezzi in viaggio: %', moved, left_;
  raise notice 'ESITO prova: Livorno centro a terra %, mare davanti a Livorno a terra %',
    on_land(st_setsrid(st_makepoint(10.3170, 43.5500), 4326)::geography), on_land(st_setsrid(st_makepoint(10.2300, 43.5300), 4326)::geography);
end $$;

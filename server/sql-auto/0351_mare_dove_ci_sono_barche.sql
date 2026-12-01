-- 0351: i servizi in mare nascevano solo in Toscana (punti in mare e porti solo lì). Ora:
--   - dove c'è una sede con barche ma nessun porto entro 30 km, si crea un approdo sulla costa più vicina;
--   - intorno a ogni approdo/porto con barche vicine si creano punti in mare (2-12 km dalla costa, mai a terra);
--   - ogni zona con barche riceve i suoi servizi in mare (oltre a quelli toscani di prima);
--   - fuori dalla Toscana la barca va dritta (le rotte che girano intorno alle isole ci sono solo in Toscana).
create or replace function public.ensure_sea_places() returns int
language plpgsql security definer set search_path = public, extensions as $$
declare b record; p record; cp geography; c geography; k int; tries int; n int := 0; nm text;
begin
  -- approdi per le sedi con barche lontane da ogni porto
  for b in select distinct bb.id, bb.name, bb.location from bases bb
            where exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = bb.id and vm.boat)
              and not exists (select 1 from ports pp where st_dwithin(pp.location, bb.location, 30000)) loop
    select st_closestpoint(cl.geom, b.location::geometry)::geography into cp from coast_lines cl order by cl.geom <-> b.location::geometry limit 1;
    continue when cp is null or not st_dwithin(cp, b.location, 30000);
    nm := 'Approdo ' || left(regexp_replace(b.name, '[^[:alnum:] ''.-]', '', 'g'), 40);
    insert into ports (name, location, island, can_unload) values (nm, cp, null, true);
    n := n + 1;
  end loop;
  -- punti in mare intorno ai porti che hanno barche entro 40 km
  for p in select pp.id, pp.name, pp.location from ports pp
            where exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id join bases bb on bb.id = v.base_id
                           where vm.boat and st_dwithin(coalesce(v.moor_location, bb.location), pp.location, 40000))
              and (select count(*) from sea_spots s where st_dwithin(s.location, pp.location, 15000)) < 6 loop
    k := 0; tries := 0;
    while k < 8 and tries < 80 loop
      tries := tries + 1;
      c := st_project(p.location, 2000 + random() * 10000, random() * 2 * pi());
      continue when on_land(c, 0) or exists (select 1 from coast_lines cl where st_dwithin(cl.geom::geography, c, 400));
      insert into sea_spots (zone, location) values ('Mare di ' || regexp_replace(p.name, '^(Approdo|Porto( di)?) ', ''), c);
      k := k + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.ensure_sea_places() from public, anon, authenticated;

-- fuori dalla Toscana niente rete di rotte: linea dritta
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.sea_path(geography,geography)'::regprocedure), E'\r\n', E'\n');
  if position('fuori dalla rete' in src) > 0 then return; end if;
  new_src := replace(src, '  if st_distance(p_from, p_to) < 3000 then return array[p_from, p_to]; end if;',
'  if st_distance(p_from, p_to) < 3000 then return array[p_from, p_to]; end if;
  -- fuori dalla rete di rotte (che c''è solo in Toscana): linea dritta
  if not exists (select 1 from sea_waypoints where st_dwithin(location, p_from, 30000))
     or not exists (select 1 from sea_waypoints where st_dwithin(location, p_to, 30000)) then return array[p_from, p_to]; end if;');
  if new_src = src then raise exception 'ESITO patch sea_path non applicata'; end if;
  execute new_src;
end $$;

create or replace function public.generate_sea_missions() returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare t record; z record; p record; n int := 0; k int;
begin
  -- 1) ogni zona con barche: un servizio in mare se lì non ce n'è già uno aperto
  for p in select pp.id, pp.location from ports pp
            where exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id join bases bb on bb.id = v.base_id
                           where vm.boat and st_dwithin(coalesce(v.moor_location, bb.location), pp.location, 30000))
            order by random() loop
    continue when exists (select 1 from missions m where m.category = 'mare' and m.status = 'aperta' and m.expires_at > now() and st_dwithin(m.location, p.location, 30000));
    continue when random() > 0.5;
    select zone, location into z from sea_spots s where st_dwithin(s.location, p.location, 25000) order by random() limit 1;
    continue when z.location is null;
    perform sea_mission_insert(z.zone, z.location);
    n := n + 1;
  end loop;
  -- 2) come prima: qualche servizio in più nei punti in mare noti (massimo 5 aperti in tutto per questa parte)
  if (select count(*) from missions where category = 'mare' and status = 'aperta' and expires_at > now()) < 5 + n then
    k := case when random() < 0.5 then 1 else 2 end;
    for i in 1 .. k loop
      select zone, location into z from sea_spots order by random() limit 1;
      perform sea_mission_insert(z.zone, z.location);
      n := n + 1;
    end loop;
  end if;
  return n;
end $$;

create or replace function public.sea_mission_insert(p_zone text, p_loc geography) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare t record;
begin
  select * into t from (values
    ('rosso', 'Annegamento', 'cardio', 9000), ('rosso', 'Arresto cardiaco in barca', 'cardio', 9500),
    ('rosso', 'Sub con malattia da decompressione', 'ps', 9000), ('rosso', 'Diportista ferito dall''elica', 'trauma_maggiore', 9500),
    ('giallo', 'Malore a bordo', 'ps', 5500), ('giallo', 'Bagnante in difficoltà', 'ps', 5000),
    ('giallo', 'Surfista disperso', 'ps', 5500), ('giallo', 'Pescatore ferito', 'ps', 5000),
    ('giallo', 'Ustione su barca', 'ps', 5000), ('giallo', 'Puntura di medusa con reazione allergica', 'ps', 4800)
  ) v(code, title, transport, reward) order by random() limit 1;
  insert into missions (category, code, title, location, slots_total, required_roles, min_certification, duration_minutes,
                        base_fatigue, reward_funds, reward_reputation, requires, transport, expires_at, source)
  values ('mare', t.code::mission_code, '🌊 ' || t.title || ' — ' || p_zone, p_loc, 1,
          jsonb_build_object('bagnino', 1, 'soccorritore_base', 1), 'trasporto', 30, case when t.code = 'rosso' then 28 else 16 end,
          t.reward, case when t.code = 'rosso' then 5 else 2 end, '{}', t.transport, now() + interval '8 minutes', 'scheduler');
end $$;
revoke execute on function public.sea_mission_insert(text, geography) from public, anon, authenticated;
revoke execute on function public.generate_sea_missions() from public, anon, authenticated;

-- approdi e punti in mare si aggiornano da soli (anche per le sedi nuove con barche), una volta l'ora con il giro "missions"
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.generate_sea_missions()'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '  -- 1) ogni zona con barche', '  if extract(minute from now()) < 3 then perform ensure_sea_places(); end if;
  -- 1) ogni zona con barche');
  execute new_src;
end $$;

do $$ declare a int; b int; begin
  a := ensure_sea_places();
  b := generate_sea_missions();
  raise notice 'ESITO approdi nuovi: %, porti ora: %, punti in mare: %, servizi in mare creati ora: %, aperti: %', a,
    (select count(*) from ports), (select count(*) from sea_spots), b,
    (select count(*) from missions where category = 'mare' and status = 'aperta' and expires_at > now());
  raise notice 'ESITO sedi con barche ancora senza porto entro 30 km: %', (select count(*) from bases bb
    where exists (select 1 from vehicles v join vehicle_models vm on vm.id = v.model_id where v.base_id = bb.id and vm.boat)
      and not exists (select 1 from ports pp where st_dwithin(pp.location, bb.location, 30000)));
end $$;

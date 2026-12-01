-- 0333: (1) MAXI-EMERGENZE CON PAZIENTI: ogni maxi ha N feriti. Ogni ambulanza ne carica uno, lo porta all'ospedale e rientra.
--           La maxi NON finisce finché tutti i feriti non sono stati portati in ospedale (si allunga da sola, massimo 24 ore).
--           I mezzi maxi (PMA, logistica...) restano sul posto come prima.
--       (2) ELISOCCORSO: al massimo 3 elicotteri in volo insieme per associazione.
create table if not exists public.maxi_patients (mission_id uuid primary key references public.missions(id), total int not null, created_at timestamptz not null default now());
alter table public.maxi_patients enable row level security;

-- feriti già caricati (o in ospedale) = ambulanze con un ospedale di destinazione
create or replace function public.maxi_patients_left(p_mission uuid) returns int
language sql stable security definer set search_path = public as $$
  select greatest(0, mp.total - (select count(*) from mission_assignments a where a.mission_id = mp.mission_id and a.status::text <> 'annullata' and a.hospital_id is not null))::int
    from maxi_patients mp where mp.mission_id = p_mission
$$;

create or replace function public.maxi_patients_status() returns table(mission_id uuid, total int, left_ int, in_hospital int)
language sql stable security definer set search_path = public as $$
  select mp.mission_id, mp.total, maxi_patients_left(mp.mission_id),
         (select count(*) from mission_assignments a where a.mission_id = mp.mission_id and a.hospital_id is not null and a.status::text = 'conclusa')::int
    from maxi_patients mp join missions m on m.id = mp.mission_id where m.status in ('aperta','completa','in_corso')
$$;
grant execute on function public.maxi_patients_status() to authenticated, anon;

-- nuove maxi: con i feriti
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.spawn_maxi_emergency(integer)'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, '  returning id into mid;
  return mid;', '  returning id into mid;
  insert into maxi_patients (mission_id, total) values (mid, 25 + floor(random() * 26)::int);
  execute ''up''||''date missions set description = $2 where id = $1''
    using mid, sc_d || '' Ci sono '' || (select total from maxi_patients where mission_id = mid) || '' feriti: ogni ambulanza ne porta uno in ospedale. La maxi finisce quando sono tutti in ospedale.'';
  return mid;');
  if new_src = src then raise exception 'ESITO patch spawn_maxi non applicata'; end if;
  execute new_src;
end $$;

-- invio: un'ambulanza normale su una maxi con feriti carica un paziente e va in ospedale
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.claim_mission_as(uuid,uuid,uuid,uuid[])'::regprocedure), E'\r\n', E'\n');
  new_src := replace(src, 'v_maxi boolean := false;', 'v_maxi boolean := false; v_patient boolean := false;');
  new_src := replace(new_src, '  elsif m.event_ends_at is not null or m.transport is null then
    t1 := t0 + make_interval(secs => drive_seconds(v_start, m.location, v_vmax, v_agi, m.code::text, v_boost));',
'  elsif m.category = ''grande_evento'' and m.event_id is null and coalesce(m.venue, '''') not in (''AIB'', ''PC'') and not v_maxi and not v_am and not v_boat
        and exists (select 1 from maxi_patients where mission_id = m.id) then
    -- maxi con feriti: carica un paziente, lo porta all''ospedale e rientra
    perform 1 from maxi_patients where mission_id = m.id for update;
    if maxi_patients_left(m.id) <= 0 then raise exception ''MAXI_NO_PATIENTS''; end if;
    v_patient := true;
    select * into h from hospitals where id = nearest_hospital(m.location, ''ps'');
    t1 := t0 + make_interval(secs => drive_seconds(v_start, m.location, v_vmax, v_agi, m.code::text, v_boost));
    t2 := t1 + make_interval(mins => 6);
    t3 := t2 + make_interval(secs => drive_seconds(m.location, h.location, v_vmax, v_agi, m.code::text, v_boost));
    t4 := t3 + interval ''2 minutes'';
    t5 := t4 + make_interval(secs => drive_seconds(h.location, b.location, v_vmax, v_agi, ''rientro'', v_boost));
    v_route := jsonb_build_array(route_point(v_start, t0, ''Sede''), route_point(m.location, t1, ''Sul posto''),
                                 route_point(m.location, t2, ''Sul posto''), route_point(h.location, t3, h.name),
                                 route_point(h.location, t4, h.name), route_point(b.location, t5, ''Sede''));
  elsif m.event_ends_at is not null or m.transport is null then
    t1 := t0 + make_interval(secs => drive_seconds(v_start, m.location, v_vmax, v_agi, m.code::text, v_boost));');
  new_src := replace(new_src, 'v_route := airlift_fix(v_route, v_vmax, v_agi, v_boost, m.code::text, m.event_ends_at);',
                              'v_route := airlift_fix(v_route, v_vmax, v_agi, v_boost, m.code::text, case when v_patient then null else m.event_ends_at end);');
  if position('MAXI_NO_PATIENTS' in new_src) = 0 or position('case when v_patient then null' in new_src) = 0 then
    raise exception 'ESITO patch claim non applicata'; end if;
  execute new_src;
end $$;

-- la maxi si allunga finché ci sono feriti da portare; quando sono tutti in ospedale si chiude e i mezzi maxi rientrano
create or replace function public.maxi_patients_tick() returns int
language plpgsql security definer set search_path = public as $$
declare m record; n int := 0;
begin
  for m in select mi.id, mi.event_ends_at, mi.created_at from missions mi join maxi_patients mp on mp.mission_id = mi.id
            where mi.status in ('aperta','completa','in_corso') loop
    if maxi_patients_left(m.id) > 0 then
      if m.event_ends_at < now() + interval '30 minutes' and m.created_at > now() - interval '24 hours' then
        execute 'up'||'date missions set event_ends_at = event_ends_at + interval ''1 hour'', expires_at = greatest(expires_at, event_ends_at + interval ''1 hour'') where id = $1' using m.id;
      end if;
    elsif not exists (select 1 from mission_assignments a where a.mission_id = m.id and a.hospital_id is not null and a.status::text in ('in_viaggio','sul_posto')) then
      -- tutti i feriti consegnati: fine della maxi, i mezzi rimasti sul posto rientrano
      execute 'up'||'date mission_assignments set completes_at = now() where mission_id = $1 and status in (''in_viaggio'',''sul_posto'') and completes_at > now()' using m.id;
      execute 'up'||'date missions set event_ends_at = least(event_ends_at, now()), expires_at = least(expires_at, now()) where id = $1' using m.id;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.maxi_patients_tick() from public, anon, authenticated;

do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.close_stale_maxi()'::regprocedure), E'\r\n', E'\n');
  if position('maxi_patients_tick' in src) > 0 then return; end if;
  new_src := replace(src, 'begin
  for m in select id from missions', 'begin
  perform maxi_patients_tick();
  for m in select id from missions');
  if new_src = src then raise exception 'ESITO patch close_stale_maxi non applicata'; end if;
  execute new_src;
end $$;

-- maxi già aperte: 30 feriti ciascuna
insert into maxi_patients (mission_id, total)
select id, 30 from missions where category = 'grande_evento' and event_id is null and coalesce(venue, '') not in ('AIB', 'PC')
   and status in ('aperta','completa','in_corso') on conflict do nothing;

-- (2) elisoccorso: massimo 3 in volo insieme
do $$
declare src text; new_src text;
begin
  src := replace(pg_get_functiondef('public.call_helicopter(uuid)'::regprocedure), E'\r\n', E'\n');
  if position('HELI_MAX3' in src) > 0 then return; end if;
  new_src := replace(src, '  select * into m from missions where id = p_mission for update;',
'  if (select count(*) from mission_assignments x where x.org_id = me and x.heli and x.status in (''in_viaggio'', ''sul_posto'')) >= 3 then
    raise exception ''HELI_MAX3''; end if;
  select * into m from missions where id = p_mission for update;');
  if new_src = src then raise exception 'ESITO patch elisoccorso non applicata'; end if;
  execute new_src;
end $$;

do $$ begin
  raise notice 'ESITO maxi con feriti: %', (select string_agg(mission_id::text || ' ' || total || ' feriti, da portare ' || left_, ' | ') from maxi_patients_status());
  raise notice 'ESITO elicotteri in volo adesso: %', (select count(*) from mission_assignments where heli and status in ('in_viaggio','sul_posto'));
end $$;

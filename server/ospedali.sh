#!/usr/bin/env bash
# Ospedali per le sedi nuove: il server non raggiunge OpenStreetMap, quindi scrive qui le zone (arrotondate a ~10 km) delle sedi
# senza ospedale entro 40 km; la GitHub Action "ospedali" le legge da /api/ospedali-richieste, scarica i pronto soccorso e
# li rimanda come file SQL in server/sql-auto.
BASE=/opt/fantasoccorritore
q() { docker exec -i supabase-db psql -U postgres -d postgres -X -A -t "$@"; }
q -c "create table if not exists public.hospital_sync (base_id uuid primary key, at timestamptz not null default now(), found int not null default 0);
      alter table public.hospital_sync enable row level security;" >/dev/null 2>&1
q -c "select coalesce(json_agg(distinct jsonb_build_object('lat', round(st_y(b.location::geometry)::numeric, 1), 'lng', round(st_x(b.location::geometry)::numeric, 1))), '[]')
        from bases b where not exists (select 1 from hospital_sync s where s.base_id = b.id and s.at > now() - interval '1 day')
         and not exists (select 1 from hospitals h where st_dwithin(h.location, b.location, 40000))" > $BASE/ospedali-richieste.tmp 2>/dev/null \
  && mv $BASE/ospedali-richieste.tmp $BASE/ospedali-richieste.json
exit 0

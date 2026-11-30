#!/usr/bin/env bash
# Ospedali per le sedi nuove: se una sede non ha un ospedale entro 40 km, li scarica da OpenStreetMap (pronto soccorso della zona).
# Chiamato dal guardiano ogni 2 minuti; ogni sede si controlla una volta sola (tabella hospital_sync).
BASE=/opt/fantasoccorritore; LOG=$BASE/gioco.log
log() { echo "$(date '+%F %T') $*" >> $LOG; echo "$(date -Is) $*" >> $BASE/ospedali.txt; tail -n 30 $BASE/ospedali.txt > $BASE/ospedali.tmp && mv $BASE/ospedali.tmp $BASE/ospedali.txt
  jq -n --arg out "$(cat $BASE/ospedali.txt)" --arg at "$(date -Is)" '{file:"zz_ospedali.mostra.log", rc:0, out:$out, at:$at}' > $BASE/sql-status/zz_ospedali.mostra.log.json; }
q() { docker exec -i supabase-db psql -U postgres -d postgres -X -A -t -v ON_ERROR_STOP=1 "$@"; }

q -c "create table if not exists public.hospital_sync (base_id uuid primary key, at timestamptz not null default now(), found int not null default 0);
      alter table public.hospital_sync enable row level security;" >/dev/null 2>/tmp/osp.err || log "errore tabella: $(head -c 300 /tmp/osp.err)"

rows=$(q -c "select b.id || ' ' || round(st_y(b.location::geometry)::numeric, 5) || ' ' || round(st_x(b.location::geometry)::numeric, 5)
               from bases b where not exists (select 1 from hospital_sync s where s.base_id = b.id)
                and not exists (select 1 from hospitals h where st_dwithin(h.location, b.location, 40000)) limit 3" 2>/tmp/osp.err) || log "errore lettura sedi: $(head -c 300 /tmp/osp.err)"
log "sedi da controllare: $(printf '%s' "$rows" | grep -c .)"
[ -z "$rows" ] && exit 0

while read -r id lat lng; do
  [ -z "$id" ] && continue
  found=0
  for filt in '["amenity"="hospital"]["emergency"="yes"]' '["amenity"="hospital"]'; do
    for r in 40000 80000; do
      json=$(curl -sS -m 90 -A "FantaSoccorritore/1.0 (gioco)" --data-urlencode "data=[out:json][timeout:60];nwr${filt}(around:${r},${lat},${lng});out center tags 40;" https://overpass-api.de/api/interpreter 2>/tmp/osp.curl || curl -sS -m 90 -A "FantaSoccorritore/1.0 (gioco)" --data-urlencode "data=[out:json][timeout:60];nwr${filt}(around:${r},${lat},${lng});out center tags 40;" https://overpass.kumi.systems/api/interpreter 2>>/tmp/osp.curl)
      [ -s /tmp/osp.curl ] && log "curl: $(head -c 200 /tmp/osp.curl)"
      log "overpass r=$r: $(printf '%s' "$json" | head -c 120 | tr '\n' ' ') ($(printf '%s' "$json" | jq '.elements|length' 2>/dev/null) elementi)"
      ins=$(printf '%s' "$json" | jq -r '.elements[]? | . as $e | ($e.tags.name // $e.tags["name:it"] // $e.tags["name:en"] // "") as $n
                 | ($e.tags["addr:city"] // "") as $c | ($e.lat // $e.center.lat) as $la | ($e.lon // $e.center.lon) as $lo
                 | select($n != "" and $la != null)
                 | [ (if $c != "" and ($n | contains($c) | not) then $n + " (" + $c + ")" else $n end), ($lo|tostring), ($la|tostring) ] | @tsv' 2>/dev/null \
            | awk -F'\t' '{ gsub(/'"'"'/, "'"''"'", $1); printf "%s('"'"'%s'"'"', st_setsrid(st_makepoint(%s, %s), 4326)::geography)", (NR>1?",":""), $1, $2, $3 }')
      if [ -n "$ins" ]; then
        n=$(q -c "with i as (insert into hospitals (name, location, capabilities, region) select v.n, v.g, '{ps,cardio,pediatria,dialisi}', 'Estero'
                    from (values $ins) v(n, g) where not exists (select 1 from hospitals h where st_dwithin(h.location, v.g, 300))
                   on conflict (name) do nothing returning 1) select count(*) from i" 2>/tmp/osp.err | tail -1)
        [ -s /tmp/osp.err ] && log "errore inserimento: $(head -c 300 /tmp/osp.err)"
        found=$((found + ${n:-0}))
        [ "${n:-0}" -gt 0 ] && break 2
      fi
    done
  done
  q -c "insert into hospital_sync (base_id, found) values ('$id', $found) on conflict (base_id) do update set at = now(), found = excluded.found" >/dev/null 2>&1
  log "Ospedali per la sede $id: $found nuovi"
done <<< "$rows"
exit 0

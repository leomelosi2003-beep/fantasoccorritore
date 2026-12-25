#!/usr/bin/env bash
# SENTINELLA: ogni minuto controlla che il gioco risponda e lo rimette in piedi da sola.
# Indipendente dal guardiano (che compila e può restare impegnato a lungo). Installata dal guardiano come fs-sentinella.timer.
# Stato leggibile da fuori: /opt/fantasoccorritore/sentinella.json (servito da /api/salute). Registro: gioco.log (righe "SENTINELLA").
BASE=/opt/fantasoccorritore; SB=$BASE/supabase; LOG=$BASE/gioco.log; ST=/run/fs-sentinella; mkdir -p $ST
log() { echo "$(date '+%F %T') SENTINELLA $*" >> $LOG; echo "$(date -Is) $*" >> $ST/fatti; tail -n 30 $ST/fatti > $ST/fatti.t && mv $ST/fatti.t $ST/fatti; }
# contatore di errori di fila per ogni controllo
fail() { local n=$(( $(cat $ST/$1 2>/dev/null || echo 0) + 1 )); echo $n > $ST/$1; echo $n; }
ok()   { echo 0 > $ST/$1; }
psqlq() { timeout 15 docker exec -e PGOPTIONS="-c statement_timeout=10s" supabase-db psql -U supabase_admin -d postgres -X -A -t -c "$1" 2>&1; }

# 0) riavvio richiesto da GitHub: se server/riavvio.txt cambia, riavvia database (docker compose restart) e sito, una volta sola
REQ=$(cat $BASE/repo/server/riavvio.txt 2>/dev/null); DONE=$(cat $BASE/riavvio.fatto 2>/dev/null)
if [ -n "$REQ" ] && [ "$REQ" != "$DONE" ]; then
  echo "$REQ" > $BASE/riavvio.fatto
  log "riavvio richiesto ($REQ): riavvio database e sito"
  (cd $SB && timeout 150 docker compose restart >/dev/null 2>&1)
  sleep 10; systemctl restart fs-web
  log "riavvio completato"
fi

# 1) database acceso e che risponde
if ! docker ps --filter name=^supabase-db$ --filter status=running -q | grep -q .; then
  log "database spento: lo accendo"; (cd $SB && docker compose up -d >/dev/null 2>&1)
fi
if [ "$(psqlq 'select 1')" = "1" ]; then ok db
else
  n=$(fail db); log "il database non risponde ($n volte di fila)"
  [ "$n" -ge 4 ] && { log "riavvio il database"; docker restart supabase-db >/dev/null 2>&1; ok db; }
fi

# 2) richieste dei giocatori bloccate: chiudo quelle oltre 2 minuti e le transazioni lasciate aperte oltre 10 minuti
#    (mai il motore del gioco: i job pg_cron girano come supabase_admin/postgres in background)
killed=$(psqlq "select count(pg_terminate_backend(pid)) from pg_stat_activity
  where datname = 'postgres' and pid <> pg_backend_pid() and (
    (usename in ('authenticator','authenticated','anon') and state = 'active' and now() - query_start > interval '2 minutes')
    or (state like 'idle in transaction%' and now() - state_change > interval '10 minutes' and backend_type = 'client backend'))")
[ -n "$killed" ] && [ "$killed" != "0" ] && [ "$killed" -eq "$killed" ] 2>/dev/null && log "chiuse $killed richieste bloccate"

# 3) API del database (kong + rest) raggiungibile dal sito
anon=$(grep '^ANON_KEY=' $SB/.env 2>/dev/null | cut -d= -f2- | tr -d '\r')
code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' -H "apikey: $anon" "http://localhost:8000/rest/v1/game_settings?select=*&limit=1")
if [[ "$code" =~ ^(200|206|401|404)$ ]]; then ok api
else
  n=$(fail api); log "API del database non risponde (codice $code, $n volte di fila)"
  [ "$n" -ge 3 ] && { log "riavvio kong, rest e auth"; docker restart supabase-kong supabase-rest supabase-auth >/dev/null 2>&1; ok api; }
fi

# 4) sito
if curl -sf -m 10 http://localhost:3000/api/version >/dev/null; then ok web
else
  n=$(fail web); log "il sito non risponde ($n volte di fila)"
  if [ "$n" -ge 2 ]; then
    if [ -d $BASE/repo/web/.next ]; then log "riavvio il sito"; systemctl restart fs-web; else log "manca la compilazione: la rifaccio"; rm -f $BASE/.built; fi
    ok web
  fi
fi

# 5) tunnel pubblico (Tailscale funnel)
tailscale status >/dev/null 2>&1 || { log "Tailscale fermo: lo riavvio"; systemctl restart tailscaled; sleep 5; }
tailscale funnel status 2>/dev/null | grep -q 3000 || { log "funnel spento: lo riaccendo"; tailscale funnel --bg 3000 >/dev/null 2>&1; }

# 6) guardiano bloccato (oltre 25 minuti): lo fermo, ripartirà da solo
if systemctl is-active -q fs-guardiano.service; then
  since=$(systemctl show -p ActiveEnterTimestampMonotonic --value fs-guardiano.service)
  now=$(awk '{printf "%d", $1*1000000}' /proc/uptime)
  [ -n "$since" ] && [ "$since" -gt 0 ] && [ $(( (now - since) / 60000000 )) -ge 25 ] && { log "guardiano bloccato da oltre 25 minuti: lo fermo"; systemctl stop fs-guardiano.service; }
fi

# 7) memoria e disco
memfree=$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo)
disk=$(df --output=pcent / | tail -1 | tr -dc 0-9)
[ "$memfree" -lt 250 ] && log "memoria quasi finita (${memfree} MB liberi)"
[ "$disk" -gt 92 ] && { log "disco al ${disk}%: pulisco immagini e log vecchi"; docker image prune -af >/dev/null 2>&1; docker builder prune -af >/dev/null 2>&1; journalctl --vacuum-size=200M >/dev/null 2>&1; }

# stato per /api/salute
tick=$(psqlq "select coalesce(round(extract(epoch from now() - max(start_time)))::int, -1) from cron.job_run_details d join cron.job j on j.jobid = d.jobid where j.jobname = 'game-tick'")
active=$(psqlq "select count(*) from pg_stat_activity where state = 'active' and backend_type = 'client backend'")
jq -n --arg at "$(date -Is)" --arg db "$(cat $ST/db)" --arg api "$(cat $ST/api)" --arg web "$(cat $ST/web)" \
  --arg mem "$memfree" --arg disk "$disk" --arg tick "$tick" --arg active "$active" --arg load "$(cut -d' ' -f1-3 /proc/loadavg)" \
  --arg fatti "$(cat $ST/fatti 2>/dev/null)" \
  '{at:$at, errori_di_fila:{database:$db, api:$api, sito:$web}, memoria_libera_mb:$mem, disco_pct:$disk, carico:$load,
    secondi_da_ultimo_tick:$tick, query_attive:$active, ultimi_interventi:($fatti | split("\n") | map(select(length>0)))}' \
  > $BASE/sentinella.json.t 2>/dev/null && mv $BASE/sentinella.json.t $BASE/sentinella.json
exit 0

#!/usr/bin/env bash
# Ogni 2 minuti: database acceso, sito che risponde, tunnel attivo, aggiornamenti da GitHub.
BASE=/opt/fantasoccorritore; REPO=$BASE/repo; WEB=$REPO/web; SB=$BASE/supabase
LOG=$BASE/gioco.log
log() { echo "$(date '+%F %T') $*" >> $LOG; }
[ -f $SB/.env ] || exit 0          # dati non ancora arrivati dal PC

anon=$(grep '^ANON_KEY=' $SB/.env | cut -d= -f2- | tr -d '\r')
printf 'NEXT_PUBLIC_SUPABASE_URL=same-origin\nNEXT_PUBLIC_SUPABASE_ANON_KEY=%s\nSUPABASE_PROXY_TARGET=http://localhost:8000\n' "$anon" > $WEB/.env.local.new
cmp -s $WEB/.env.local.new $WEB/.env.local || { mv $WEB/.env.local.new $WEB/.env.local; rm -f $BASE/.built; }
rm -f $WEB/.env.local.new

# SENTINELLA (server/sentinella.sh): controllo ogni minuto, indipendente dal guardiano. Si installa/aggiorna da sola.
if [ ! -f /etc/systemd/system/fs-sentinella.timer ] || ! systemctl is-enabled -q fs-sentinella.timer 2>/dev/null; then
  cat > /etc/systemd/system/fs-sentinella.service <<U
[Unit]
Description=FantaSoccorritore sentinella (controllo ogni minuto)
[Service]
Type=oneshot
TimeoutStartSec=170
ExecStart=/bin/bash $REPO/server/sentinella.sh
U
  cat > /etc/systemd/system/fs-sentinella.timer <<U
[Unit]
Description=Sentinella ogni minuto
[Timer]
OnBootSec=1min
OnUnitActiveSec=1min
AccuracySec=5s
[Install]
WantedBy=timers.target
U
  systemctl daemon-reload; systemctl enable --now fs-sentinella.timer; log "Sentinella installata"
fi

docker ps --filter name=^supabase-db$ --filter status=running -q | grep -q . || { log "Database fermo, lo avvio"; (cd $SB && docker compose up -d >/dev/null 2>&1); }

build() {
  cd $WEB && export BUILD_SHA=$(git -C $REPO rev-parse --short HEAD)
  npm install --no-audit --no-fund >/dev/null 2>&1 && npm run build >> $LOG 2>&1
}
git -C $REPO fetch -q && git -C $REPO merge -q --ff-only '@{u}' 2>/dev/null
HEAD=$(git -C $REPO rev-parse HEAD)
if [ "$HEAD" != "$(cat $BASE/.built 2>/dev/null)" ]; then
  log "Nuova versione $HEAD, compilo..."
  if build; then echo $HEAD > $BASE/.built; systemctl restart fs-web; log "Aggiornato."; else log "Build fallita, resta la versione precedente."; fi
fi

# SQL automatico: ogni file nuovo in server/sql-auto/ viene eseguito UNA volta, in una sola transazione
# (se fallisce non cambia niente). Esito in $BASE/sql-status/<file>.json, letto da /api/sql-status.
SQLDIR=$REPO/server/sql-auto; DONE=$BASE/.sql-applicati; mkdir -p $BASE/sql-status; touch $DONE
for f in $(ls $SQLDIR/*.sql 2>/dev/null | sort); do
  n=$(basename $f); grep -qx "$n" $DONE && continue
  echo "$n" >> $DONE
  case "$n" in *.admin.*) U=supabase_admin ;; *) U=postgres ;; esac
  # mai bloccare il guardiano: attesa di un lock al massimo 20 s, ogni comando al massimo 3 minuti, tutto al massimo 5 minuti
  out=$(timeout 300 docker exec -i -e PGOPTIONS="-c lock_timeout=20s -c statement_timeout=180s" supabase-db \
        psql -U $U -d postgres -v ON_ERROR_STOP=1 -1 -X -A < $f 2>&1); rc=$?
  log "SQL $n ($U) rc=$rc"
  jq -n --arg n "$n" --argjson rc $rc --arg out "$(printf '%s' "$out" | tail -c 60000)" --arg at "$(date -Is)" \
     '{file:$n, rc:$rc, out:$out, at:$at}' > $BASE/sql-status/$n.json
done

# ospedali da OpenStreetMap per le sedi nuove senza ospedale vicino
timeout 600 bash $REPO/server/ospedali.sh || true

if ! curl -sf -m 20 http://localhost:3000/api/version >/dev/null; then
  sleep 20; curl -sf -m 20 http://localhost:3000/api/version >/dev/null || { log "Sito fermo, lo riavvio"; systemctl restart fs-web; }
fi
tailscale funnel --bg 3000 >/dev/null 2>&1 || true
# disco: pulizia immagini Docker inutili se si supera l'85% (MAI i volumi)
[ "$(df --output=pcent / | tail -1 | tr -dc 0-9)" -gt 85 ] && { log "Disco pieno, pulisco immagini"; docker image prune -af >/dev/null; docker builder prune -af >/dev/null; }
exit 0

#!/bin/sh
# Ops sidecar (M4-E4-S01): nightly pg_dump + offsite copy, and RAM/disk/game/WebSocket checks with webhook alerts.
# Runs as the `ops` compose service (image target `ops`: postgres client + rclone). See docs/ops/monitoring.md.
#   ops.sh loop     run forever: checks every CHECK_INTERVAL_SEC, backup once a day at/after BACKUP_AT (UTC HHMM)
#   ops.sh backup   one backup now (dump, local retention, offsite upload + retention)
#   ops.sh check    one round of checks now
#   ops.sh alert <message>   send a test alert
set -u
BACKUP_DIR=${BACKUP_DIR:-/backups}
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-14}
BACKUP_AT=${BACKUP_AT:-0300}
INTERVAL=${CHECK_INTERVAL_SEC:-300}
RAM_PCT=${ALERT_RAM_PCT:-80}
DISK_PCT=${ALERT_DISK_PCT:-80}
DISK_PATH=${ALERT_DISK_PATH:-$BACKUP_DIR}
WS_FAILS=${ALERT_WS_FAILS:-20}
GAME_URL=${GAME_URL:-http://game:8080}
STATE=${OPS_STATE_DIR:-/tmp}
TAG=${ALERT_TAG:-numerouno}

log() { echo "$(date -u +%FT%TZ) $*"; }

# One JSON body for every supported webhook: Slack reads `text`, Discord `content`, Telegram `text`
# (chat_id goes in the URL query). Extra fields are ignored by all three.
alert() {
  msg="[$TAG] $*"
  log "ALERT $msg"
  [ -n "${ALERT_WEBHOOK_URL:-}" ] || return 0
  esc=$(printf '%s' "$msg" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n\t' '  ')
  wget -q -T 10 -O /dev/null --header 'Content-Type: application/json' \
    --post-data "{\"text\":\"$esc\",\"content\":\"$esc\"}" "$ALERT_WEBHOOK_URL" \
    || log "ERROR webhook delivery failed"
}

# Alert once when a check starts failing and once when it recovers, not every interval.
state() { # state <name> <ok|fail> <message>
  f="$STATE/ops-$1"; prev=$(cat "$f" 2>/dev/null || echo ok)
  if [ "$2" = fail ] && [ "$prev" = ok ]; then alert "FIRING $1: $3"
  elif [ "$2" = ok ] && [ "$prev" = fail ]; then alert "RESOLVED $1: $3"; fi
  echo "$2" > "$f"
}

check() {
  ram=$(awk '/^MemTotal:/{t=$2} /^MemAvailable:/{a=$2} END{printf "%d", (t-a)*100/t}' /proc/meminfo)
  [ "$ram" -gt "$RAM_PCT" ] && s=fail || s=ok
  state ram $s "host RAM used ${ram}% (threshold ${RAM_PCT}%)"

  disk=$(df -P "$DISK_PATH" | awk 'NR==2{sub("%","",$5); print $5}')
  [ "$disk" -gt "$DISK_PCT" ] && s=fail || s=ok
  state disk $s "disk used ${disk}% at $DISK_PATH (threshold ${DISK_PCT}%)"

  if wget -q -T 5 -O /dev/null "$GAME_URL/healthz"; then s=ok; else s=fail; fi
  state game $s "game $GAME_URL/healthz"

  # WS failures = rejected upgrades + socket errors since the previous check. A counter that went down
  # means the game restarted, so that round only re-baselines.
  m=$(wget -q -T 5 -O - "$GAME_URL/metrics" 2>/dev/null) || return 0
  num() { printf '%s' "$m" | sed -n "s/.*\"$1\":\([0-9]*\).*/\1/p"; }
  total=$(( $(num wsUpgradeFailures) + $(num wsErrors) ))
  prev=$(cat "$STATE/ops-ws-total" 2>/dev/null || echo "$total")
  echo "$total" > "$STATE/ops-ws-total"
  [ "$total" -ge "$prev" ] || return 0
  delta=$((total - prev))
  [ "$delta" -ge "$WS_FAILS" ] && s=fail || s=ok
  state ws $s "$delta WebSocket failures in the last ${INTERVAL}s (threshold $WS_FAILS; open sockets $(num wsOpen))"
}

backup() {
  f="$BACKUP_DIR/${PGDATABASE}-$(date -u +%Y%m%d-%H%M%S).dump"
  # -Fc is compressed already (gzip-level zlib), so no extra gzip; pg_restore reads it directly.
  if ! pg_dump -Fc -f "$f.part" 2>"$STATE/ops-dump.err"; then
    alert "FIRING backup: pg_dump failed: $(head -c 300 "$STATE/ops-dump.err")"; rm -f "$f.part"; return 1
  fi
  mv "$f.part" "$f"
  log "backup written $f ($(wc -c < "$f") bytes)"
  find "$BACKUP_DIR" -maxdepth 1 -name '*.dump' -mtime +$((RETENTION_DAYS - 1)) -print -delete
  if [ -z "${BACKUP_REMOTE:-}" ]; then
    alert "FIRING backup: BACKUP_REMOTE is not set, backup kept on this host only"; return 1
  fi
  if ! rclone copy "$f" "$BACKUP_REMOTE" 2>"$STATE/ops-up.err"; then
    alert "FIRING backup: offsite upload to $BACKUP_REMOTE failed: $(tail -c 300 "$STATE/ops-up.err")"; return 1
  fi
  rclone delete --min-age "${RETENTION_DAYS}d" --include '*.dump' "$BACKUP_REMOTE" \
    || alert "FIRING backup: offsite retention cleanup failed on $BACKUP_REMOTE"
  log "backup uploaded to $BACKUP_REMOTE"
}

loop() {
  log "ops loop: checks every ${INTERVAL}s, backup daily at/after ${BACKUP_AT} UTC, retention ${RETENTION_DAYS}d"
  while :; do
    check
    today=$(date -u +%Y%m%d)
    if [ "$(date -u +%H%M)" -ge "$BACKUP_AT" ] && [ "$(cat "$BACKUP_DIR/.last-backup" 2>/dev/null)" != "$today" ]; then
      # A failed day is not retried until tomorrow, so one broken run cannot spam alerts every interval.
      backup; echo "$today" > "$BACKUP_DIR/.last-backup"
    fi
    sleep "$INTERVAL"
  done
}

case ${1:-loop} in
  loop) loop ;;
  backup) backup ;;
  check) check ;;
  alert) shift; alert "$*" ;;
  *) echo "usage: ops.sh [loop|backup|check|alert <msg>]" >&2; exit 2 ;;
esac

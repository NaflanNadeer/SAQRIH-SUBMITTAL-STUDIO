#!/bin/bash
# Single host, one cycle per database. Keep status outside the web mount.
set -eu
umask 077
cd "$(dirname "$0")/.."
if [[ ${STUDIO_STORAGE:-} == neon ]]; then
  mkdir -p .private
  touch .private/neon.lock
  db="$PWD/.private/neon.lock"
else
: "${STUDIO_DB:?Set STUDIO_DB to an existing absolute database path}"
[[ $STUDIO_DB == /* && -f $STUDIO_DB ]] || exit 64
db=$(realpath "$STUDIO_DB")
fi
id=$(printf %s "$db" | sha256sum | cut -d' ' -f1)
dir=".private/operations/$id"
mkdir -p "$dir"
if [[ ${1:-} == watch ]]; then
  exec 8>"$dir/supervisor.lock"
  flock -n 8 || exit 75
  while true; do
    bash scripts/operations.sh once || echo "Operations degraded ($?)" >&2
    sleep 300
  done
fi
exec 9<"$db"
flock -n 9 || exit 75
status=0
run_stage() {
  local name=$1 code=0
  shift
  "$@" >/dev/null 2>&1 || code=$?
  printf '%s %s %s\n' "$(date +%s)" "$name" "$code" | tee "$dir/$name.tmp"
  mv "$dir/$name.tmp" "$dir/$name"
  if ((code)); then status=1; fi
}
case "${1:-once}" in
  once)
    run_stage monitor node scripts/monitor.mjs
    run_stage scan node scripts/scan.mjs
    run_stage worker node scripts/worker.mjs
    run_stage render node scripts/render.mjs
    ;;
  health)
    for name in monitor scan worker render; do
      if ! read -r epoch stage code < "$dir/$name" || [[ $stage != "$name" || $code != 0 || ! $epoch =~ ^[0-9]+$ ]] || ((epoch > EPOCHSECONDS || EPOCHSECONDS - epoch > 1800)); then
        echo "$name unavailable, failed or overdue"
        status=1
      fi
    done
    ;;
  *) exit 64 ;;
esac
exit "$status"

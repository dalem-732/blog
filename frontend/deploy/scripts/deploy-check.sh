#!/usr/bin/env bash
# Pull main if remote changed, then rebuild frontend stack.
# Cron (as user postlink): * * * * * /var/www/postlink/frontend/deploy/scripts/deploy-check.sh >> ~/logs/deploy-frontend.log 2>&1
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

BRANCH="${DEPLOY_BRANCH:-main}"
LOCK_FILE="${DEPLOY_LOCK_FILE:-$ROOT/.deploy.lock}"
STATE_FILE="${DEPLOY_STATE_FILE:-$ROOT/.deploy-state}"
REMOTE="${DEPLOY_REMOTE:-origin}"

mkdir -p "$(dirname "$LOCK_FILE")"

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "[deploy-check] another deploy is running, skip"
  exit 0
fi

git fetch "$REMOTE" "$BRANCH"

LOCAL_SHA="$(git rev-parse HEAD)"
REMOTE_SHA="$(git rev-parse "$REMOTE/$BRANCH")"

if [ "$LOCAL_SHA" = "$REMOTE_SHA" ]; then
  echo "[deploy-check] no updates ($LOCAL_SHA)"
  exit 0
fi

echo "[deploy-check] updating $LOCAL_SHA -> $REMOTE_SHA"
git merge --ff-only "$REMOTE/$BRANCH"

"$ROOT/deploy/scripts/deploy-build.sh"

echo "$REMOTE_SHA $(date -u +%Y-%m-%dT%H:%M:%SZ)" >"$STATE_FILE"
echo "[deploy-check] done"

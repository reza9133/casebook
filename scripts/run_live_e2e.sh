#!/usr/bin/env bash
# Runs the live end-to-end script against Studionet (or any RPC_URL) and keeps a copy of the output.
#
#   bash scripts/run_live_e2e.sh                       # deploy a fresh contract and run everything
#   bash scripts/run_live_e2e.sh --deploy-only
#   bash scripts/run_live_e2e.sh --address 0x...        # reuse a deployed contract
#
# A run takes 10 to 25 minutes. In Codespaces, run it detached so that a closed browser tab does not stop it:
#   nohup bash scripts/run_live_e2e.sh > reports/run.log 2>&1 &  then  tail -f reports/run.log
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

PYTHON="${PYTHON:-python3}"
if ! "$PYTHON" -c 'import genlayer_py, requests' >/dev/null 2>&1; then
  echo "Installing requirements..."
  "$PYTHON" -m pip install -q -r requirements.txt
fi

export PYTHONUNBUFFERED=1
mkdir -p reports
LOG="reports/last-run.log"
set +e
"$PYTHON" scripts/live_e2e.py "$@" 2>&1 | tee "$LOG"
STATUS=${PIPESTATUS[0]}
set -e
echo
echo "Exit status: $STATUS (log: $LOG, JSON report: newest file in reports/)"
exit "$STATUS"

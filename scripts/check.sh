#!/usr/bin/env bash
# Every offline gate, in order. Needs no key and no network beyond the one-time download of the GenVM runner.
set -euo pipefail
cd "$(dirname "$0")/.."

export GENVM_VERSION="${GENVM_VERSION:-v0.6.0-rc16}"
PYTHON="${PYTHON:-python3}"

echo "== 1/4 compile"
"$PYTHON" -c 'import ast,pathlib,sys; [ast.parse(p.read_text(encoding="utf-8")) for d in ("contracts","scripts","tests") for p in pathlib.Path(d).rglob("*.py")]'

echo "== 2/4 static safety rules (genvm-lint lint)"
genvm-lint lint contracts/casebook.py

echo "== 3/4 ABI schema against the Studionet runner ($GENVM_VERSION)"
"$PYTHON" scripts/gen_abi.py

echo "== 4/4 tests (static guards and Direct Mode)"
"$PYTHON" -m pytest -q

echo "All offline gates passed."

#!/usr/bin/env bash
# `npm run compare-piece -- <piece id> [--seconds 600] [--start 1000]` (manifest-player ticket 07):
# renders an imported piece alone through AURA's player (src/engine/manifest/piece-render.test.ts), then
# compares it with soundscape-skills' render of the same stretch (compare-piece.py).
# SOUNDSCAPE_SKILLS points elsewhere than ../soundscape-skills.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SKILLS="${SOUNDSCAPE_SKILLS:-$ROOT/../soundscape-skills}"
PY="$SKILLS/.venv/bin/python"
PIECE="${1:?usage: npm run compare-piece -- <piece id> [--seconds N] [--start S]}"
shift
SECONDS_=600
START=1000
while [ $# -gt 0 ]; do
  case "$1" in
    --seconds) SECONDS_="$2"; shift 2 ;;
    --start) START="$2"; shift 2 ;;
    *) echo "compare-piece: unknown option $1" >&2; exit 1 ;;
  esac
done
[ -x "$PY" ] || { echo "compare-piece: no Python environment at $SKILLS/.venv" >&2; exit 1; }
echo "Rendering $PIECE alone through AURA's player, ${SECONDS_} s from ${START} s…"
cd "$ROOT"
AURA_PIECE_COMPARE="$PIECE" AURA_PIECE_SECONDS="$SECONDS_" AURA_PIECE_START="$START" \
  npx vitest run src/engine/manifest/piece-render.test.ts --reporter=dot
echo "Rendering the same stretch with soundscape-skills and comparing…"
exec "$PY" "$ROOT/tools/manifest-player/compare-piece.py" "$PIECE" --skills "$SKILLS"

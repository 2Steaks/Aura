#!/usr/bin/env bash
# Runs import-piece.py with soundscape-skills' Python (numpy, scipy, soundfile, its engine).
# SOUNDSCAPE_SKILLS points elsewhere than ../soundscape-skills.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SKILLS="${SOUNDSCAPE_SKILLS:-$ROOT/../soundscape-skills}"
PY="$SKILLS/.venv/bin/python"
[ -x "$PY" ] || { echo "import-piece: no Python environment at $SKILLS/.venv (uv venv there)" >&2; exit 1; }
exec "$PY" "$ROOT/tools/manifest-player/import-piece.py" --skills "$SKILLS" "$@"

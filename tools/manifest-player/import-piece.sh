#!/usr/bin/env bash
# `npm run import-piece -- <piece>.aura.zip [--draft] [--no-render] [--no-compare] [--no-verify]` (ADR 0030):
# runs import-piece.py with the libraries in requirements.txt, through uv. Needs uv and ffmpeg.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
command -v uv >/dev/null || { echo "import-piece: needs uv (https://docs.astral.sh/uv/)" >&2; exit 1; }
exec uv run --quiet --no-project --with-requirements "$ROOT/tools/manifest-player/requirements.txt" \
  python "$ROOT/tools/manifest-player/import-piece.py" "$@"

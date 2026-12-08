#!/usr/bin/env bash
# `npm run encode-bed -- deep-focus.soft-noise [--seconds 900]` (ADR 0031):
# encodes `renders/bed-<preset>.wav` into chunked MP3s with the piece import's encoder.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
command -v uv >/dev/null || { echo "encode-bed: needs uv (https://docs.astral.sh/uv/)" >&2; exit 1; }
command -v ffmpeg >/dev/null || { echo "encode-bed: needs ffmpeg" >&2; exit 1; }
exec uv run --quiet --no-project --with-requirements "$ROOT/tools/manifest-player/requirements.txt" \
  python "$ROOT/tools/beds/encode-bed.py" "$@"

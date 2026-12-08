#!/usr/bin/env bash
# `npm run compare-piece -- <piece id>` (manifest-player ticket 07, ADR 0030): renders an imported piece
# alone through AURA's player (src/engine/manifest/piece-render.test.ts) over the stretch the studio
# rendered for it, then compares the two (compare-piece.py). The studio's render comes in the piece's
# package; `npm run import-piece` unpacks it into renders/reference/<id>/.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PIECE="${1:?usage: npm run compare-piece -- <piece id>}"
REF="$ROOT/renders/reference/$PIECE/reference.json"
[ -f "$REF" ] || { echo "compare-piece: no reference for $PIECE ($REF): import its package again" >&2; exit 1; }
command -v uv >/dev/null || { echo "compare-piece: needs uv (https://docs.astral.sh/uv/)" >&2; exit 1; }
read -r START SECONDS_ < <(node -e "const r=require('$REF'); console.log(r.start_s, r.seconds)")
echo "Rendering $PIECE alone through AURA's player, ${SECONDS_} s from ${START} s…"
cd "$ROOT"
AURA_PIECE_COMPARE="$PIECE" AURA_PIECE_SECONDS="$SECONDS_" AURA_PIECE_START="$START" \
  npx vitest run src/engine/manifest/piece-render.test.ts --reporter=dot
echo "Comparing with the studio's render of the same stretch…"
exec uv run --quiet --no-project --with-requirements "$ROOT/tools/manifest-player/requirements.txt" \
  python "$ROOT/tools/manifest-player/compare-piece.py" "$PIECE"

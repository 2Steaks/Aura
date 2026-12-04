#!/usr/bin/env bash
# Plan fixtures for AURA's decision port (ADR 0027, manifest-player ticket 02): every decision
# soundscape-skills' renderer makes, exported by its own `plan` command, for ticket 03's
# conformance test. Written to src/engine/manifest/fixtures/:
#
#   <piece>-<seed>.plan.json        [0, 3600 s)
#   <piece>-<seed>-cycle.plan.json  60 s around the first cycle boundary, as its own window
#   plans.json                      engine_decisions_version, numpy, the skills commit
#
# Three seeds per piece: the manifest's own and two others. Run on arm64 only: numpy there
# fuses `uniform`, x86-64 doesn't, and the last-bit difference breaks exact conformance
# (ticket 01). Plans read real recordings (frame counts, RMS gains), so the skills repo's
# audio cache must be filled first: `python -m soundscape catalogue fetch` there.
#
#   tools/manifest-player/fixtures.sh [path/to/soundscape-skills]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SKILLS="$(cd "${1:-$ROOT/../soundscape-skills}" && pwd)"
OUT="$ROOT/src/engine/manifest/fixtures"
PY="$SKILLS/.venv/bin/python"
[ -x "$PY" ] || PY=python3

if [ "$(uname -m)" != arm64 ]; then
  echo "fixtures.sh: run on arm64 (numpy's fused uniform; see ticket 01)" >&2
  exit 1
fi

# piece  manifest (in the skills repo)  cycle_s  seeds
PIECES=(
  "rainfall examples/rainfall/manifest.json 1200 42 7 20261204"
  "woodland-endless examples/woodland-endless/manifest.json 900 20261130 7 20261204"
)

mkdir -p "$OUT"
cd "$SKILLS"
for row in "${PIECES[@]}"; do
  read -r piece manifest cycle s1 s2 s3 <<<"$row"
  for seed in "$s1" "$s2" "$s3"; do
    "$PY" -m soundscape plan "$manifest" --from 0 --to 3600 --seed "$seed" -o "$OUT/$piece-$seed.plan.json"
    "$PY" -m soundscape plan "$manifest" --from $((cycle - 30)) --to $((cycle + 30)) --seed "$seed" \
      -o "$OUT/$piece-$seed-cycle.plan.json"
  done
done

"$PY" - "$OUT" "$(git rev-parse HEAD)" "$(git status --porcelain -- soundscape examples assets/catalogue.json | wc -l | tr -d ' ')" <<'EOF'
import json, sys
from pathlib import Path
import numpy as np
out, commit, dirty = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
plans = sorted(out.glob("*.plan.json"))
versions = {json.loads(p.read_text())["engine_decisions_version"] for p in plans}
assert len(versions) == 1, versions
(out / "plans.json").write_text(json.dumps({
    "$comment": "Written by tools/manifest-player/fixtures.sh from soundscape-skills' `plan` command. Do not edit.",
    "engine_decisions_version": versions.pop(),
    "numpy": np.__version__,
    "soundscape_skills_commit": commit + ("-dirty" if dirty else ""),
    "plans": [p.name for p in plans],
}, indent=1) + "\n")
print(f"wrote {len(plans)} plans and plans.json (engine_decisions_version {json.loads((out / 'plans.json').read_text())['engine_decisions_version']})")
EOF

# The repo's lint checks formatting; Prettier changes whitespace only, never a value.
cd "$ROOT" && npx prettier --log-level warn --write "$OUT"/*.plan.json "$OUT"/plans.json

#!/usr/bin/env bash
# Plan fixtures for AURA's decision port (ADR 0027, manifest-player ticket 02): every decision
# soundscape-skills' renderer makes, exported by its own `plan` command, for ticket 03's
# conformance test. Written to src/engine/manifest/fixtures/:
#
#   <piece>-<seed>.plan.json        [0, 3600 s) (the coverage manifest: [0, 600 s))
#   <piece>-<seed>-cycle.plan.json  60 s around the first cycle boundary, as its own window
#   coverage-<seed>-window.plan.json  a window inside the coverage manifest
#   <piece>.manifest.json           the manifest the plans came from
#   <piece>.catalogue.json          the catalogue entries its sources pin (all of them if one
#                                   searches by tags), in catalogue order (the
#                                   order the engine resolves them in), each with `frames` at the
#                                   manifest's rate taken from the plan (null if no plan uses it)
#   plans.json                      engine_decisions_version, numpy, the skills commit
#
# Each piece at its own seed and two others. These are the engine port's own test pieces; a piece
# AURA imports brings its plans in its package instead (`npm run import-piece`, ADR 0030), listed
# under `packages` in plans.json, and this script leaves them as the import wrote them. Run on arm64 only: numpy there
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

# piece  manifest (relative to the skills repo)  seeds  windows (from:to:suffix)
PIECES=(
  "rainfall examples/rainfall/manifest.json 42,7,20261204 0:3600: 1170:1230:-cycle"
  "woodland-endless examples/woodland-endless/manifest.json 20261130,7,20261204 0:3600: 870:930:-cycle"
  # not a piece: every decision path the two pieces never take (short-take loops, curator regions,
  # a sequential take in a region, tag search, hybrid and fallback sources, a fixed duration)
  "coverage $ROOT/tools/manifest-player/coverage.manifest.json 5,11 0:600: 250:350:-window"
  # event layers (ticket 10): a fixed piece with recorded events, and an endless one with all three
  # onset patterns, triggers and constraints (soundscape-skills' own test fixture)
  "ocean examples/ocean/manifest.json 7,13 0:300: 100:160:-window"
  "events tests/fixtures/woodland-endless-synthetic.json 20261130,7 0:1800: 870:930:-cycle"
  "events-fixed $ROOT/tools/manifest-player/events-fixed.manifest.json 3 0:900: 200:260:-window"
)

mkdir -p "$OUT"
cd "$SKILLS"
for row in "${PIECES[@]}"; do
  read -r piece manifest seeds windows <<<"$row"
  cp "$manifest" "$OUT/$piece.manifest.json"
  for seed in ${seeds//,/ }; do
    for window in $windows; do
      IFS=: read -r from to suffix <<<"$window"
      "$PY" -m soundscape plan "$manifest" --from "$from" --to "$to" --seed "$seed" \
        -o "$OUT/$piece-$seed$suffix.plan.json"
    done
  done
done

"$PY" - "$OUT" "$(git rev-parse HEAD)" "$(git status --porcelain -- soundscape examples assets/catalogue.json | wc -l | tr -d ' ')" <<'EOF'
import json, sys
from pathlib import Path
import numpy as np
out, commit, dirty = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
index = out / "plans.json"
packages = json.loads(index.read_text()).get("packages", {}) if index.exists() else {}
catalogue = json.loads(Path("assets/catalogue.json").read_text())["assets"]


def pinned(source):
    if source["type"] == "recording" and not source.get("asset_ids"):
        yield from (a["id"] for a in catalogue)   # a tag search can match any entry
    yield from source.get("asset_ids") or []
    for c in source.get("components", []):
        yield from pinned(c["source"])
    for f in source.get("fallbacks", []):
        yield from pinned(f)


for mf in sorted(out.glob("*.manifest.json")):
    piece, m = mf.name.removesuffix(".manifest.json"), json.loads(mf.read_text())
    if piece in packages:   # imported from a package: its catalogue came with it
        continue
    ids = {i for layer in m["layers"] for i in pinned(layer["source"])}
    frames = {}
    for p in out.glob(f"{piece}-*.plan.json"):
        frames.update({k: v["frames"] for k, v in json.loads(p.read_text())["assets"].items()})
    (out / f"{piece}.catalogue.json").write_text(json.dumps({
        "$comment": "Written by tools/manifest-player/fixtures.sh from soundscape-skills' catalogue. Do not edit.",
        "sample_rate": m["mix"]["output"]["sample_rate"],
        "assets": [dict(a, frames=frames.get(a["id"])) for a in catalogue if a["id"] in ids],
    }, indent=1, ensure_ascii=False) + "\n")

plans = sorted(out.glob("*.plan.json"))
versions = {json.loads(p.read_text())["engine_decisions_version"] for p in plans}
assert len(versions) == 1, versions
(out / "plans.json").write_text(json.dumps({
    "$comment": "Written by tools/manifest-player/fixtures.sh from soundscape-skills' `plan` command. Do not edit.",
    "engine_decisions_version": versions.pop(),
    "numpy": np.__version__,
    "soundscape_skills_commit": commit + ("-dirty" if dirty else ""),
    "plans": [p.name for p in plans],
    "packages": packages,
}, indent=1) + "\n")
print(f"wrote {len(plans)} plans and plans.json (engine_decisions_version {json.loads((out / 'plans.json').read_text())['engine_decisions_version']})")
EOF

# The repo's lint checks formatting; Prettier changes whitespace only, never a value.
cd "$ROOT" && npx prettier --log-level warn --write "$OUT"/*.plan.json "$OUT"/*.manifest.json "$OUT"/*.catalogue.json "$OUT"/plans.json

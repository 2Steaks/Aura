#!/bin/zsh
# fetch-next.sh: download and catalogue the chosen Freesound originals in the owner's order
# (download-queue.tsv: thunder, waves, night). Freesound's daily download limit stops it
# cleanly; each original is downloaded and catalogued before the next starts, so rerun after
# the reset and it carries on where it left off. The download queue is never re-fetched: an
# original already in assets/originals/ is skipped.
#
# Needs, in ~/Sites/aura-studio/.env: FREESOUND_API_KEY and FREESOUND_OAUTH_TOKEN. The OAuth
# token expires after 24 h; `cd ~/Sites/aura-studio && .venv/bin/python -m soundscape
# freesound login > token.sh` prints a new one (FREESOUND_CLIENT_ID must be set too).
#
# Run from anywhere: .scratch/recorded-nature/screens/fetch-next.sh
set -u
screens=${0:A:h}
cd ~/Sites/aura-studio || { echo "No ~/Sites/aura-studio." >&2; exit 1; }
set -a; . ./.env; set +a
# `freesound login > token.sh` writes the 24 h OAuth token there; take it over `.env`'s when present.
if [[ -s token.sh ]]; then set -a; . ./token.sh; set +a; fi
if [[ -z ${FREESOUND_API_KEY:-} || -z ${FREESOUND_OAUTH_TOKEN:-} ]]; then
  echo "FREESOUND_API_KEY and FREESOUND_OAUTH_TOKEN must be in ~/Sites/aura-studio/.env." >&2
  exit 1
fi
mkdir -p assets/originals
# A download and its catalogue entry are two steps; each is skipped on a rerun when done, so a
# failure between them is repaired rather than losing the download.
catalogued() {
  .venv/bin/python - "$1" <<'PY'
import json, sys
assets = json.load(open("assets/catalogue.json"))["assets"]
sys.exit(0 if any(a["id"] == f"fs-{sys.argv[1]}" for a in assets) else 1)
PY
}
while IFS=$'\t' read -r id tags segments; do
  [[ -z $id || $id == \#* ]] && continue
  files=(assets/originals/fs-$id.*(N))
  files=(${files:#*.part})   # a killed download leaves .part: never mistake it for the original
  if (( ${#files} > 0 )); then
    echo "= fs-$id already downloaded"
  else
    ext=$(curl -sS -H "Authorization: Token $FREESOUND_API_KEY" \
      "https://freesound.org/apiv2/sounds/$id/?fields=type" |
      python3 -c 'import json,sys; print(json.load(sys.stdin)["type"])') || exit 1
    file=assets/originals/fs-$id.$ext
    echo "+ fs-$id ($tags) downloading…"
    code=$(curl -sS -L --http1.1 --retry 5 --retry-all-errors --retry-delay 5 \
      -w '%{http_code}' -o "$file.part" \
      -H "Authorization: Bearer $FREESOUND_OAUTH_TOKEN" \
      "https://freesound.org/apiv2/sounds/$id/download/")
    if [[ $code != 200 ]]; then
      rm -f "$file.part"
      echo "! fs-$id: HTTP $code. If 429 or 403, the daily limit is spent: rerun after the reset." >&2
      exit 1
    fi
    mv "$file.part" "$file"
  fi
  if catalogued "$id"; then
    echo "= fs-$id already catalogued"
  else
    "$screens/fs_add.sh" "$id" "$tags" "$segments" || exit 1
  fi
done < "$screens/download-queue.tsv"
echo "Queue done."

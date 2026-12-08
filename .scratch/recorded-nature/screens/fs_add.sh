#!/bin/zsh
# fs_add.sh <id> <extra tags> [auto]: catalogue a downloaded Freesound original with its licence
# and credit; `auto` cuts it into usable events (intermittent sources: thunder rolls, owl calls),
# `-` or omitted catalogues the whole file (continuous beds: thunder, night, waves).
cd ~/Sites/aura-studio; set -a; . ./.env; set +a
id=$1; tags=$2; segments=${3:-}
meta=$(curl -s -H "Authorization: Token $FREESOUND_API_KEY" "https://freesound.org/apiv2/sounds/$id/?fields=name,username,license,url")
name=$(echo $meta | python3 -c 'import json,sys;print(json.load(sys.stdin)["name"])')
user=$(echo $meta | python3 -c 'import json,sys;print(json.load(sys.stdin)["username"])')
lic=$(echo $meta | python3 -c 'import json,sys;l=json.load(sys.stdin)["license"];print("CC0" if "/zero/" in l else "CC-BY" if "/by/" in l else "REFUSE "+l)')
url="https://freesound.org/s/$id/"
[[ $lic == REFUSE* ]] && { echo "$id: $lic"; exit 1; }
args=(--id fs-$id --tags "freesound,$tags" --licence $lic --source-url $url --description "$name")
[[ $lic == CC-BY ]] && args+=(--attribution "$user (Freesound)")
[[ $segments == auto ]] && args+=(--segments auto)
.venv/bin/python -m soundscape catalogue add $(ls assets/originals/fs-$id.* | head -1) $args

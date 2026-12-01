# Makers: what to ask each, and the commands

Always pass AURA's constraints to the maker; never assume it knows them.

## nature-soundscape-designer (places)

Load the skill and write the manifest **beside the recipe**: `soundscapes/<id>/nature.manifest.json`.
Brief it with: the place, time, weather, mood and use case as usual, plus AURA's facts:

- AURA plays only its nine synthesised sources (birds, brook, rain, leaves, wind, thunder, bonfire,
  crickets, waves), at most four, as a fixed mix. Prefer `procedural` sources with the generators that
  map (`rain`, `drips` → rain; `stream` → brook; `surf` → waves; `wind`; `leaf-rustle` → leaves;
  `insect-chorus`, `insect-chirp` → crickets). Force a mapping with `"x-aura-source": "<source>"`, or
  leave a layer out with `"none"`.
- Identifiable recorded layers (a species, a specific shore) won't play from the manifest: route them
  to a recorded lane instead (ingest), and set them `"x-aura-source": "none"` in the manifest.
- No `extensions.aura` block is needed: the recipe holds the identity.

Its checker runs inside `npm run soundscape`. Its warnings are advice; its errors stop the compile.

## music-production (drums, one-shots, phrases)

Configuration: `~/.music-skill/local-config.studio.json`. Run `studio.py doctor --config <it>` once a
session. Banks installed: default (MIT), `vcsl` (CC0: Steinway, marimba, vibraphone, harp...),
`vcsl_world` (CC0: frame drums, cajon, shakers, kalimba...), Surge XT (3,008 patches). Others (the
`rusty` real kit, 513 MB; `iowa_*`) via `fetch_soundbanks.py --only <name>`, after telling the owner the
size and getting a yes. Music rendered with these needs no credit: the set's licence is `CC0-1.0`.

### One-shots (pops, plinks, hits) → an events lane

Write `soundscapes/<id>/<set>.oneshots.json`, then `python3 tools/recorded/oneshots.py <it>`:

```json
{ "set": "pops", "licence": "CC0-1.0",
  "part": { "engine": "surge", "surge": { "preset": "<catalog id>" } },
  "notes": [ { "key": 76, "velocity": 60, "beats": 0.25 }, ... 6–12 notes, varied keys and velocities ],
  "reverb_db": -30 }
```

Find patches with `studio.py sounds --role pluck --character short,bright --seed <n>` (or `--role
percussion`); a soundfont part is `{ "instrument": "vcsl 0:12" }` (marimba), a drum machine `{ "engine":
"drum_synth", "kit": { "style": "909" } }`. Keep notes in the bed's key where pitched. Dry
(`reverb_db` −30 or lower): the lane places them; AURA adds no reverb to recordings, so a touch of room
in the render is the only room they get.

### Phrases (music) → a sequence lane

Copy `tools/recorded/sets/evening.py` to `tools/recorded/sets/<set>.py` and write the phrases there
(the music-production workflow applies: brief, words, review, rounds). AURA's rules for phrases:
6–10 phrases, 20–40 s each, each starting and ending softly so any may follow any; spaced in the
project so each is cut with its tail and none of the next; all in one key, recorded as `ROOT_HZ` (the
bed's drone root: Relax's D2 is 73.42 Hz); no dominant cadences; the skill's review run and answered
before rendering. Then `python3 tools/recorded/sets/<set>.py compose`, render with the skill,
`… slice`.

### A Pulse kit

A kit spec, `{"kit": "real", "voices": {"thump": {"instrument": "rusty 128:0", "key": 43}, "kick": {...,
"key": 36}, "shaker": {..., "key": 42}, "tick": {..., "key": 37}}}`, then:
`python3 tools/beat-samples/compose.py --kit <spec>`, render with the skill, `python3
tools/beat-samples/slice.py`. The kit joins `beat-bank.json` with gain 1; run `npx vitest run
src/engine/pulse.test.ts`: "is as loud recorded as synthesised" fails with the factor to scale that
kit's gains by. Set them, run again until it passes. Voices are thump (Heartbeat), kick, shaker, tick
(Minimal); pick pieces that do those jobs softly (kick, hi-hat or shaker, rim or stick).

## Recordings found online

Sources that suit AURA, licence by licence: Freesound filtered to CC0 or CC BY (`license=cc0`,
`license=by`), NOAA and US National Park Service (public domain as US federal works; check each),
MBARI MARS hydrophone on Freesound (CC BY 4.0; whale song), xeno-canto (mostly NC: usually not
usable). Never NC or ND. Write the credit as `<what>, <who>, <where> (<licence>)`.

Freesound's originals need the owner's login; its HQ previews (128 kbps MP3,
`cdn.freesound.org/previews/<id[:3]>/<id>_<user>-hq.mp3`) download without one and are good enough
for most beds and calls. Long hydrophone files run to an hour or more: fetch one, not a set.

## Recordings (found or the owner's) → AURA

```
python3 tools/recorded/ingest.py <files> --set <set> --as auto                 # what's there
python3 tools/recorded/ingest.py <files> --set <set> --as phrases|bed|one-shots \
    --licence own-recording|CC0-1.0|public-domain|CC-BY-4.0 [--credit "..."] \
    [--count 8] [--seconds 40] [--part harmonic|percussive|low|high] \
    [--versions pitch,dark,reverse,granular] [--dry-run]
```

`--dry-run` first: it writes `renders/recorded/<set>/preview.wav` (the clips with gaps) and
`report.json` (where each was cut), for the owner to hear before the set goes into the app. Without it
the set is written to `public/recorded/<set>/` and `recorded-sets.json`, budget and licence checked.

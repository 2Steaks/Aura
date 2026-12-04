# Routing: each element to where AURA plays it, and who makes it

Read the element for what it does in the mix (a pulse, a floor, punctuation, a tune) before what it
is called. Each row: the AURA part it lands on, the maker, and the catch.

## Beats and drums

| Element | AURA part | Maker | Notes |
|---|---|---|---|
| A steady, soft beat; "gentle techno"; "minimal" | Pulse `minimal`, 100–124 BPM; techno sits at its top (118–124) | none (data) | `machine` kit for an electronic feel. True techno (four-on-the-floor kick, off-beat hat, 120–130) is a new Style: [extending.md](extending.md#a-pulse-style) |
| A heartbeat, a slow thump | Pulse `heartbeat`, 52–72 | none | Sleep and Relax |
| A melodic pulse, mallets | Pulse `soft`, 60–90 (marimba) | none | Tuned to the bed's root |
| "A real drum", "real-sounding drums" | A Pulse **kit** of recorded hits | music-production: the CC0 `rusty` kit (Big Rusty Drums, a real rock kit, many velocity layers), or `vcsl_world` hand drums | A new kit: [makers.md](makers.md#a-pulse-kit). Real drums are loud and peaky: Pulse level 0.4–0.5 |
| An 808, a 909 | Pulse kit `machine` (soft 808), or a new kit from `drum_synth` 909 | music-production | |
| A drum fill, a breakbeat, a groove that isn't a steady pattern | Not the Pulse (it plays steady patterns). Phrases on a `sequence` lane | music-production, `tools/recorded/sets/` | Each phrase must start and end softly; the beat then drifts against the Pulse, so don't combine both |

## Scattered sounds and textures

| Element | AURA part | Maker | Notes |
|---|---|---|---|
| Popping, bubbling, plinks, blips, clicks | `events` lane of one-shots | music-production via `tools/recorded/oneshots.py` (a Surge pluck or a short mallet), or found CC0 pops via `ingest.py --as one-shots` | Ask which pop: water bubbles, vinyl crackle, synth pops. 4–12 a minute reads as "nice", more as busy; pitch ±2–4 st and pan 0.7–0.9 keep them alive |
| Soft grains, glints, a low resonance now and then | Bed texture events (`bed.texture`) | none | Synthesised, cheap; only with a bed |
| Water drops, drips | Nature `rain` (drips map there) or an `events` lane of recorded drops | nature-soundscape-designer, or ingest | |
| Animal calls (a specific bird, an owl, frogs, gulls) | `events` lane of recorded calls | ingest from found recordings (xeno-canto: check each licence, most are NC; Freesound CC0/CC BY) | AURA's birds are a generic synthesised chorus: no species |

## Places and backdrops

| Element | AURA part | Maker | Notes |
|---|---|---|---|
| A place: forest, rain, stream, night, fire, wind | Nature scene | nature-soundscape-designer | Up to four sources; what the manifest can't map is reported |
| Whale song, a hydrophone, underwater | `sequence` lane (`phrases`, mono) | ingest from MBARI MARS on Freesound (CC BY 4.0, credit) or NOAA/NPS (public domain) | 6–10 clips of 30–45 s; `--part harmonic` keeps song, drops reef clicks |
| Sea, surf on a shore | Nature `waves`, quietly, or a recorded bed | | Waves crest high: keep them lower than wind |
| City, café, a train: any non-natural ambience | `sequence` lane (`bed`) from recordings | ingest | Licence first |
| A drone, a warm hum, "ambient" | Bed `flagship` with `harmonic-pad` at 0, or the flagship whole | none | The category's flagship is already a designed drone |
| A signed-off soundscape-skills piece (rain on a tent, a wood after rain) | `piece` (ADR 0027): the manifest performed live, layers under the listener's control | soundscape-skills, then **Import a piece** in SKILL.md | Only `approved` pieces, endless, continuous recorded layers; 15 MB of recordings at most; its own loudness calibration |

## Music

| Element | AURA part | Maker | Notes |
|---|---|---|---|
| Piano, guitar, strings, pads, a melody | `sequence` lane of phrases | music-production, a composer script in `tools/recorded/sets/` (copy `evening.py`) | Phrases 20–40 s, soft starts and ends, one key = the bed's root; the bed's pad off (`bed.levels`) |
| A bass line, a synth sequence | phrases, as above | music-production (Surge) | Tempo-locked music and the Pulse don't share a clock: either phrases or the Pulse carries time |

## The owner's own recordings

Always through `ingest.py`, licence `own-recording`. First `--as auto` (it reports what each file holds
and suggests a route), then the owner chooses: a backdrop (`bed` or `phrases`), punctuation
(`one-shots`), layers of it (`--part harmonic|percussive|low|high`), and new versions
(`--versions pitch,dark,reverse,granular`). Play them the `preview.wav` before writing the set.

## Can't play (say so, offer the nearest)

Vocals and lyrics; anything tempo-synced to the Pulse except the Pulse itself; sounds that respond to
each other ("an owl answered by another"); a scene that changes over the hour (timeline phases). The
nearest: a recorded `events` lane for calls, phrases for sung material without words, separate
Soundscapes for different times of a scene.

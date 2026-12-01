---
Status: accepted, extended by ADR 0026 (recorded lanes: several per Soundscape, sequence or events)
---

# Recorded stems, re-sequenced: format, budget and player

ADR 0023 allowed recorded music as stems the engine re-sequences over a generative bed. This
records how (soundscape-library ticket 06).

## Decision

- **Phrases, not tracks.** A stem set is 6–10 phrases composed with the music-production skill,
  each 20–40 s, each a complete thought that starts and ends softly, all in one key. The engine
  plays them one after another in an order the Seed chooses, none again while it is among the
  last three (`STEM_NO_REPEAT`), each overlapping the next by 6 s on equal-power curves
  (`STEM_CROSSFADE_SECONDS`). Eight phrases with that rule give tens of thousands of
  sequences an hour, so a session never repeats one audibly; the music within a phrase is fixed.
- **Over a generative bed.** A stem Soundscape is a Preset with `stems: { set, level }` whose
  Layers are its bed (a drone, noise, a little texture), its harmony's roots set to the set's
  key (`rootHz` in `recorded-sets.json`), so nothing is pitch-shifted. Before the phrases load, or if
  they fail to, the bed plays alone.
- **MP3, as the beat's hits** (ADR 0022): decoded by `decodeAudioData` in every browser AURA
  supports, Safari included, and already proven there by the beat. Opus would be smaller, but
  its support in Safari's `decodeAudioData` has varied by version and container; not verified
  here, so not relied on. 160 kbps stereo, 48 kHz.
- **Budget: 5 MB per stem Soundscape** (about 260 s of phrases at 160 kbps), precached so it plays
  offline. A Soundscape over it doesn't ship (`tools/recorded/audiolib.py` refuses). First set at 3 MB;
  the first composed set, eight 32 s phrases of solo piano, came to 4.9 MB, and 96 kbps would
  have cost a solo piano its clarity, so the budget went up rather than the quality down.
- **Loudness** is the Soundscape's, as for any Preset: the phrases are normalised at build time
  and the Preset's `output.gainDb` levels the whole, held by the acceptance tests.
- **The engine never fetches** (architecture §2): `src/app/recorded.ts` loads and decodes every set
  in the background after the sound starts and calls `engine.setStemBank`.
- **Made reproducibly**, like the beat's hits: `tools/recorded/` writes the project, the skill
  renders it, a slicer cuts one file per phrase into `public/recorded/<set>/` and writes
  `src/engine/recorded/recorded-sets.json`.

## Consequences

- The stems sum in after the space stage, beside nature: the phrases carry their own room, so
  the engine's reverb doesn't double it.
- Phrases are fixed music; variety comes from order and from the bed under them. If a listener
  comes to recognise a phrase, the set needs more or longer phrases, not more randomness.
- **Pending:** the first composed set, a 15-minute render through the audio assertions, and the
  owner's listen before a second is made.

# 07: Environmental texture layer

**What to build:** The space feels inhabited. Sparse, soft, procedurally synthesised texture events (tonal glints, filtered grains, distant resonances) appear at irregular times, with pitch from the harmonic vocabulary and pan, level and decay drawn from configured ranges. Soft attacks and natural decays mean nothing startles. Concurrent events are capped, and finished events release their nodes so long sessions don't leak.

**Blocked by:** 06

**Status:** resolved

- [x] Texture layer implements the layer contract; event scheduler driven by the generative director with jittered intervals
- [x] Event types enabled per the soundscape's texture selection; pitches from the current harmonic vocabulary
- [x] Hard cap on concurrent events; finished events disconnected and released
- [x] State snapshot reports active node count
- [x] Test: texture soloed passes peak, click, NaN and spectral checks; no event has an attack fast enough to trip the discontinuity check
- [x] Test: event onset intervals are irregular (no detectable fixed period)
- [x] Test: at high density over a long render, node count in the snapshot stays bounded; dispose afterwards is clean
- [x] Glossary: Texture event
- [x] WAV render saved and a listening note added (numeric note; the human listening pass is still PENDING)

## Comments

**2026-11-27, resolved.** `layers/environmental-texture.ts` plays glints, grains and resonances; the director (`director/director.ts`) cues them on their own sub-stream, 5 s ahead, with tones from the chord sounding at each cue. Caps: 4 events at once, 2 of them tonal, which keeps the engine at or under 32 oscillators at the worst instant. Pan, level and decay come from per-kind design ranges in the Layer: the Soundscape configuration has no fields for them yet, and sound design (handoff 3) can add them if a Mode needs its own. The snapshot gains `events` (sounding, waiting, nodes held).

Fixed along the way:
- the cue horizon cut from 12 s to 5 s, so held event nodes stay well under the node cap;
- grains raised 13 dB after measurement;
- `npm run test:renders` crashing on long renders (now written in chunks).

Open: every listening question in the development status's texture findings.

# 07: Environmental texture layer

**What to build:** The space feels inhabited. Sparse, soft, procedurally synthesised texture events (tonal glints, filtered grains, distant resonances) appear at irregular times, with pitch from the harmonic vocabulary and pan, level and decay drawn from configured ranges. Soft attacks and natural decays mean nothing startles. Concurrent events are capped, and finished events release their nodes so long sessions don't leak.

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] Texture layer implements the layer contract; event scheduler driven by the generative director with jittered intervals
- [ ] Event types enabled per the soundscape's texture selection; pitches from the current harmonic vocabulary
- [ ] Hard cap on concurrent events; finished events disconnected and released
- [ ] State snapshot reports active node count
- [ ] Test: texture soloed passes peak, click, NaN and spectral checks; no event has an attack fast enough to trip the discontinuity check
- [ ] Test: event onset intervals are irregular (no detectable fixed period)
- [ ] Test: at high density over a long render, node count in the snapshot stays bounded; dispose afterwards is clean
- [ ] Glossary: Texture event
- [ ] WAV render saved and a listening note added

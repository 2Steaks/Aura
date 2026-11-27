# 06: The first real AURA layer

**What to build:** The first sound that genuinely sounds like AURA: a soft, warm, slowly drifting harmonic layer built on the layer contract. It replaces the test tone, so the shell and offline renders play it. It isn't final sound design, but it must meet the `instruction.md` bar: no raw oscillator tone, nothing harsh, smooth evolution.

**Blocked by:** 04, 05

**Status:** ready-for-agent

- [ ] Layer implements the layer contract and replaces the test tone in the engine
- [ ] Gentle harmonic content with gentle filtering and slow drift driven by the seeded random source
- [ ] Test: a long render (≥ 30s) passes peak, click, NaN and silence assertions
- [ ] Test: spectral balance shows no harsh high-frequency energy and no excessive sub-bass
- [ ] Test: output is not static over time (measurable slow variation) while staying click-free
- [ ] WAV render saved, and a critical listening pass done and noted in the development-status document
- [ ] App shell plays this layer live via start/stop
- [ ] Changelog updated

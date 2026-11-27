# 05: Organic noise layer with worklet fallback

**What to build:** Breath and texture: coloured noise (pink, brown, band-limited variants) that swells and recedes like weather, with slow multi-band filter motion. It never sounds like hiss or static, and never outputs raw white noise. Noise is generated in an AudioWorklet. If the worklet fails to load, the engine falls back to buffer-based noise and still sounds clean.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Noise layer implements the layer contract; colours selected by the soundscape's texture selection
- [ ] Coloured noise generated in an AudioWorklet processor
- [ ] Fallback to buffer-based noise sources when worklet loading fails; engine creation option to force the failure for tests
- [ ] Slow amplitude swells and multi-band filter motion via the modulation system; filter Q capped
- [ ] Shared checks library gains a resonance-peak assertion (narrow spectral peak above threshold), proven against synthetic signals
- [ ] Test: noise soloed passes peak, click, NaN, spectral (no harsh highs) and resonance-peak checks
- [ ] Test: with worklet forced to fail, output is non-silent and passes the same guardrails
- [ ] Test: noise level varies measurably over time (swells) within bounds
- [ ] ADR: native vs AudioWorklet rule and fallback
- [ ] WAV render saved and a listening note added

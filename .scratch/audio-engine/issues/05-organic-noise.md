# 05: Organic noise layer with worklet fallback

**What to build:** Breath and texture: coloured noise (pink, brown, band-limited variants) that swells and recedes like weather, with slow multi-band filter motion. It never sounds like hiss or static, and never outputs raw white noise. Noise is generated in an AudioWorklet. If the worklet fails to load, the engine falls back to buffer-based noise and still sounds clean.

**Blocked by:** 03

**Status:** resolved

- [x] Noise layer implements the layer contract; colours selected by the soundscape's texture selection
- [x] Coloured noise generated in an AudioWorklet processor
- [x] Fallback to buffer-based noise sources when worklet loading fails; engine creation option to force the failure for tests
- [x] Slow amplitude swells and multi-band filter motion via the modulation system; filter Q capped
- [x] Shared checks library gains a resonance-peak assertion (narrow spectral peak above threshold), proven against synthetic signals
- [x] Test: noise soloed passes peak, click, NaN, spectral (no harsh highs) and resonance-peak checks
- [x] Test: with worklet forced to fail, output is non-silent and passes the same guardrails
- [x] Test: noise level varies measurably over time (swells) within bounds
- [x] ADR: native vs AudioWorklet rule and fallback
- [x] WAV render saved and a listening note added (numeric note; the human listening pass is still PENDING)

## Comments

**2026-11-27, resolved.** `src/engine/layers/organic-noise.ts` (bands: rain/pink, wind/brown, air/pink) and `src/engine/noise/` (shared generators, worklet processor, buffer fallback, `loadEngineWorklets`); ADR 0008. The worklet loads outside `createEngine`, so `start` stays synchronous. The engine probes for it at creation, and `disableWorklets` forces the fallback. The snapshot gains `worklets`. Q caps live in `params/filter-limits.ts`; ticket 08 applies them everywhere.

Findings:
- Chromium's offline render with a worklet active is reproducible only to about −116 dBFS (documented in ADR 0008; the fallback path is exact).
- The node budget became a sanity cap (250) on measured render-speed evidence (architecture §11).

Still to do: a listening pass.

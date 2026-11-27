# 03: Audio checks library and WAV export

**What to build:** A shared set of audio assertions that every phase uses to judge rendered output, plus the ability to save any test render as a WAV file for critical listening. The assertions must be shown to catch real defects, not just pass on good audio.

**Blocked by:** 02

**Status:** resolved

- [x] Assertions available: peak ceiling, RMS within a window range, discontinuity (click) detection above a threshold, NaN/Inf/denormal detection, unintended-silence detection, coarse spectral-balance summary (low / mid / high energy)
- [x] Each assertion has tests against synthetic signals with known defects (an injected click, a clipped sine, a silence gap, a NaN sample, a harsh high-frequency signal) proving it fails when it should
- [x] Each assertion also passes on a known-clean signal
- [x] The harness can write a rendered buffer to a WAV file on demand
- [x] The existing tracer test from 02 is migrated to use the shared assertions

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Verified all items:

- `src/testing/audio-assertions.ts`: peak, RMS window, click/discontinuity, NaN/Inf/denormal, unintended-silence and spectral-balance assertions (later phases added mono, stereo-movement, periodicity and resonance checks).
- `src/testing/audio-assertions.test.ts`: each assertion fails on its synthetic defect (clipped sine, injected click, silence gap, NaN, harsh high tone) and passes on clean signals.
- `src/testing/wav.ts`: on-demand WAV export (`saveRender`, opt-in via `AURA_WRITE_RENDERS=1`); tested in `src/testing/wav.test.ts`.
- `src/engine/engine.test.ts` uses the shared assertions, so the tracer test from ticket 02 is migrated.

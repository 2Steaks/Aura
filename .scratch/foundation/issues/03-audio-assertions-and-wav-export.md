# 03: Audio checks library and WAV export

**What to build:** A shared set of audio assertions that every phase uses to judge rendered output, plus the ability to save any test render as a WAV file for critical listening. The assertions must be shown to catch real defects, not just pass on good audio.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Assertions available: peak ceiling, RMS within a window range, discontinuity (click) detection above a threshold, NaN/Inf/denormal detection, unintended-silence detection, coarse spectral-balance summary (low / mid / high energy)
- [ ] Each assertion has tests against synthetic signals with known defects (an injected click, a clipped sine, a silence gap, a NaN sample, a harsh high-frequency signal) proving it fails when it should
- [ ] Each assertion also passes on a known-clean signal
- [ ] The harness can write a rendered buffer to a WAV file on demand
- [ ] The existing tracer test from 02 is migrated to use the shared assertions

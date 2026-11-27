# 02: Space stage: reverb, delay and per-layer sends

**What to build:** Every layer sits in one believable acoustic space. A shared reverb uses a procedurally generated impulse response (built from the seed and the soundscape's space settings, with no audio asset files). A subtle delay adds depth without rhythmic echoes. Both are filtered on the return so highs stay soft. Each layer has its own send level. Stereo width stays mono-compatible.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Shared reverb send/return with procedural impulse response generated at start from the seeded random source and space configuration
- [ ] Delay with long, non-tempo, modulated times and high-damped feedback; returns low-pass filtered
- [ ] Per-layer send levels, typed, clamped and smoothed
- [ ] Shared checks library gains stereo-movement and mono-compatibility (mono-sum energy loss) assertions, each proven against synthetic signals with known defects
- [ ] Test: with the space stage active, output passes peak, click, NaN and spectral checks
- [ ] Test: mono sum loses no more than the set amount of energy relative to stereo
- [ ] Test: no rhythmic echo pattern detectable (delay doesn't create a periodic level pattern)
- [ ] ADR: procedural reverb impulse response
- [ ] WAV render saved and a listening note added to the development-status document
- [ ] Glossary: Space stage

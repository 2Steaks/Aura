# 02: Space stage: reverb, delay and per-layer sends

**What to build:** Every layer sits in one believable acoustic space. A shared reverb uses a procedurally generated impulse response (built from the seed and the soundscape's space settings, with no audio asset files). A subtle delay adds depth without rhythmic echoes. Both are filtered on the return so highs stay soft. Each layer has its own send level. Stereo width stays mono-compatible.

**Blocked by:** 01

**Status:** resolved

- [x] Shared reverb send/return with procedural impulse response generated at start from the seeded random source and space configuration
- [x] Delay with long, non-tempo, modulated times and high-damped feedback; returns low-pass filtered
- [x] Per-layer send levels, typed, clamped and smoothed
- [x] Shared checks library gains stereo-movement and mono-compatibility (mono-sum energy loss) assertions, each proven against synthetic signals with known defects
- [x] Test: with the space stage active, output passes peak, click, NaN and spectral checks
- [x] Test: mono sum loses no more than the set amount of energy relative to stereo
- [x] Test: no rhythmic echo pattern detectable (delay doesn't create a periodic level pattern)
- [x] ADR: procedural reverb impulse response
- [x] WAV render saved and a listening note added to the development-status document (numeric note; the human listening pass is still PENDING)
- [x] Glossary: Space stage

## Comments

**2026-11-27, resolved.** `src/engine/space/` (space stage, procedural IR, ADR 0006). Sends are engine-owned Parameters `<layer>.reverb-send` and `<layer>.delay-send` on every Layer (registry `SEND_PARAMETERS`), post-level. The wet return fades with the Layers, so stop still reaches exact silence within 2.5 s. The bus latency margin went from 20 ms to 30 ms because long-tailed nodes keep the bus filters ringing down for longer. New checks: `assertMonoCompatible`, `assertStereoMovement`, `assertNoPeriodicity`. Numbers in development-status "Space stage findings". Still to do: a human listening pass on `space-default-seed-1-40s`.

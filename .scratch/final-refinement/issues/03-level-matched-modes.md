# 03: Level-matched modes

**What to build:** Switching between Deep Focus, Creative and Relax never changes perceived loudness, and Sleep sits deliberately a little quieter. Calibrate each mode's output to a common loudness target and keep peak headroom, so the safety limiter stays mostly idle in normal use. Lock this in with audit tests.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Loudness target, Sleep offset and tolerance are chosen from approved listening renders and recorded as design constants
- [ ] An audit test confirms each mode's integrated loudness is within tolerance of its target at several seeds and at default settings
- [ ] An audit test confirms the limiter is not doing sustained gain reduction at default settings (peak stays below the limiter threshold with margin)
- [ ] Before/after audition WAVs are rendered, and the listening log records that switching modes needs no volume adjustment
- [ ] Typecheck, lint, tests and build pass

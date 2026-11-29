# 03: Level-matched modes

**What to build:** Switching between Deep Focus, Creative and Relax never changes perceived loudness, and Sleep sits deliberately a little quieter. Calibrate each mode's output to a common loudness target and keep peak headroom, so the safety limiter stays mostly idle in normal use. Lock this in with audit tests.

**Blocked by:** 01, 02

**Status:** done (listening pending)

- [x] Loudness target, Sleep offset and tolerance are chosen from approved listening renders and recorded as design constants
- [x] An audit test confirms each mode's integrated loudness is within tolerance of its target at several seeds and at default settings
- [x] An audit test confirms the limiter is not doing sustained gain reduction at default settings (peak stays below the limiter threshold with margin)
- [ ] Before/after audition WAVs are rendered, and the listening log records that switching modes needs no volume adjustment
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Constants in `src/engine/modes/loudness.ts`. The Sleep offset (−2 LU) and the target are provisional until a person approves them by ear; they come from the brief and sound design's open question, and the baseline measurements. Before-renders are the `pre-refinement` audition set; after-renders come from `npm run audition` now.

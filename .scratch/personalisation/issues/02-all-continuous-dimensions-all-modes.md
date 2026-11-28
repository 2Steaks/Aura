# 02: Every continuous dimension in all four modes, with per-mode caps

**What to build:** Directional feedback for intensity, movement, brightness and density works in Deep Focus, Creative, Relax and Sleep. Each mode decides how it can safely be personalised, so no amount of feedback can push a mode outside its character or remove its variation.

**Blocked by:** 01

**Status:** implemented (listening to the extremes PENDING)

- [x] Each mode's sound-design definition declares, for every continuous preference dimension, its mapping onto parameters and variation ranges and its maximum allowed shift (for example, Sleep tightly caps rising movement and brightness)
- [x] Preference bias carries a bounded offset and a bounded narrowing factor per continuous dimension
- [x] Exploration floor: narrowing never reduces a dimension below a documented minimum share of its designed variation range
- [x] Shell exposes directional feedback for all four dimensions
- [x] Engine tests: in each mode, each dimension's bias moves its audio correlate in the expected direction (movement → modulation variance, brightness → spectral balance, intensity → RMS within safe bounds, density → event or onset rate where applicable)
- [x] Engine tests: maximum and minimum bias on every dimension in every mode stay within designed ranges and pass peak, click, NaN and harshness assertions over a long render
- [x] Facade test: bias never exceeds the mode's caps or breaches the exploration floor
- [ ] (renders saved; listening PENDING) WAV renders of extreme biases per mode saved and critically listened to; caps tightened where anything sounds worse; notes in development status

## Comments

**2026-11-28, implemented.**

- **Bias shape.** `{ lean, narrowing }` per dimension.
- **Per-Mode limits.** `personalisation.maxShift` per dimension is `{ less, more }` in the Preset's Soundscape. Defaults are 0.25 each way. Sound design sets each Mode's values (requested).
- **Narrowing.** Closes brightness, density and swell ranges, keeping at least half the designed width (`EXPLORATION_FLOOR`).
- **Shell.** Less/more for all four dimensions.
- **Tests.** Each dimension's correlate in isolation, plus the extremes in every Mode: healthy, inside the guardrails, leaning the right ways. Narrowing is shown never to breach the floor.
- **Measurements.** In the development status. A full preference moves a Mode −2.6 to +1.7 LU.
- **Not done:**
  - Listening to `preference-<mode>-less/more`.
  - Tightening caps by ear (sound design).
  - Movement's correlate is only tested in isolation on the bed: in a full Mode the beating dominates short-term movement (audio-engine ticket 13).

**2026-11-28, per-Mode caps set.** Sound design declared `personalisation.maxShift` for every dimension on each flagship in `src/engine/modes/catalogue.ts` (commit 77809b1): Sleep narrowest and nearly one-way, Deep Focus and Relax held back on brightening, Creative widest. Cap item ticked; the listening pass on the extreme renders is still open.

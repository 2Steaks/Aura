# 13: Tonal Layers' movement Parameter also sets their beat rate

**Status:** resolved (implementation, tests and measurements done; the listening pass was waived by the owner on 2026-12-08)

**Found in:** ticket 08 (development status, Open investigation).

In the foundation, pads and drone, `movement` scales both the modulation depth and the detune between each oscillator pair. Lower movement means slower beats, which means deeper, minute-long swells: the foundation swings 4.6 dB at 0.06 against 2.4 dB at 0.6. At exactly 0 the pairs phase-lock and sum up to 4 dB louder. The movement macro avoids this by scaling the routes instead, but the Parameter itself, and any Mode that sets it low, has the problem (Sleep's pad sits at 0.15).

- [x] Give the beat rate a floor (or decouple beating from movement), so lowering movement makes the sound calmer and never louder. Done 2026-12-08: the Parameter still scales the rate, but never below a 0.15× floor (Sleep's designed pad rate), so 0 keeps the floor's detune instead of phase-locking; the routes still reach 0.
- [x] Update the "movement 0 holds still" tests to the new meaning, and re-measure the Modes. Done 2026-12-08: the layer tests now check the shimmer survives at 0 and the phase-lock loudness is gone; the beat-rate floor is unit-tested; every shipped Mode starts at the same rate as before, so its measurements stand.
- [x] Listening pass on the foundation and pads at movement 0, 0.15 and 0.6. **Waived by the owner on 2026-12-08** (approved without a listening pass; the measurements and tests above stand as the evidence).

## Comments

**2026-11-28, evidence from sound design (sound-design ticket 08's comments, commit 1113427):**

- **Beating dominates short-term level change in every Mode.** On 6 s windows, Creative reads as the least changing Mode (9.7 dB/min against Deep Focus's 12.4). Soloed 6 s rates: drone about 16 dB/min, foundation 14–18 dB/min, in both Sleep and Deep Focus. So the beating, not the designed drift, is most of what a level meter sees moving.
- **Sleep's slow movement comes from its pad.** On 30 s windows: 2.12 dB/min, 5 dB spread, conductor off. The pad's movement Parameter doesn't change it, which is further evidence that movement doesn't control what it's named for.
- **Implication for the fix:** a beat-rate floor alone may not calm the foundation and drone at short timescales. Their pair levels (unequal, but close) set how deep each beat is, so the fix should look at beat depth as well as rate.

**2026-11-30, new evidence from Sleep.** Soloed in Sleep, the harmonic pad's level moves 1.6–2.8 dB/min (spread 3.6–5.2 dB, 30 s windows) whether movement is 0.5 or 0, with or without Scene level changes, and with chords held for 10 minutes; it dominates the full mix's 1.5 dB/min, 3× Sleep's 0.5 dB/min swell ceiling. Consistent with beating between each tone's detuned oscillator pair, uncontrolled by the movement macro. Details: `sound-design/05`, comment of the same date.

**2026-11-30, later.** The owner hears Sleep as steady, and perceptually weighted the whole mix moves alike in every Mode (1.0–2.0 LU/min). The pad's beating is real but not audible as level movement in Sleep; it stays a question about movement at low settings, not about Sleep's steadiness.

**2026-12-08, fixed with a beat-rate floor.** `BEAT_RATE_FLOOR = 0.15` and `beatRateMovement` live in `src/engine/layers/layer.ts`; the foundation, pad and drone now scale each pair's detune by `beatRateMovement(movement)` instead of `movement`, so the rate never falls below 0.15× the designed value. That floor is Sleep's own pad rate, the calmest any shipped Mode uses, so every shipped Mode's beating is unchanged; what changes is that a design below 0.15, or movement taken to 0, keeps the floor's detune instead of slowing into minute-long swells or phase-locking (the old foundation +2.6 dB and pad +4 dB loudness jumps). The routes still scale all the way to 0.

Tried and rejected, all without listening: decoupling the rate entirely (a fixed default rate makes Sleep's measured level change 13/min against its 12 ceiling and breaks its wind-down checks), fading the beat depth instead (also breaks Sleep's guardrails), and freezing the rate at each Soundscape's value (a 3.3 dB level step in the change-of-mind transition). The floor keeps the shipped sound and every guardrail intact.

Measured on the foundation (Seed 1, 120 s, soloed and dry): movement 0 has a 1.66 six-second level spread (the shimmer is present) and is 0.15 dB above movement 0.15, against the old phase-lock's +2.6 dB; the pad at 0 is within 1 dB of 0.15 over 8 s (the old lock was +4 dB). The floor is unit-tested in `src/engine/layers/layer.test.ts`; the layer tests check the shimmer survives at 0 and 0 is not louder than 0.15. Evidence: `npm run verify` passes (typecheck, lint, every Vitest suite, the production build, and the 63 e2e tests in Chromium, Firefox and WebKit). **Listening:** waived by the owner on 2026-12-08; approved on the measurements and tests above, without a separate listening pass.

# 13: Tonal Layers' movement Parameter also sets their beat rate

**Status:** needs-triage

**Found in:** ticket 08 (development status, Open investigation).

In the foundation, pads and drone, `movement` scales both the modulation depth and the detune between each oscillator pair. Lower movement means slower beats, which means deeper, minute-long swells: the foundation swings 4.6 dB at 0.06 against 2.4 dB at 0.6. At exactly 0 the pairs phase-lock and sum up to 4 dB louder. The movement macro avoids this by scaling the routes instead, but the Parameter itself, and any Mode that sets it low, has the problem (Sleep's pad sits at 0.15).

- [ ] Give the beat rate a floor (or decouple beating from movement), so lowering movement makes the sound calmer and never louder.
- [ ] Update the "movement 0 holds still" tests to the new meaning, and re-measure the Modes.
- [ ] Listening pass on the foundation and pads at movement 0, 0.15 and 0.6.

## Comments

**2026-11-28, evidence from sound design (sound-design ticket 08's comments, commit 1113427):**

- **Beating dominates short-term level change in every Mode.** On 6 s windows, Creative reads as the least changing Mode (9.7 dB/min against Deep Focus's 12.4). Soloed 6 s rates: drone about 16 dB/min, foundation 14–18 dB/min, in both Sleep and Deep Focus. So the beating, not the designed drift, is most of what a level meter sees moving.
- **Sleep's slow movement comes from its pad.** On 30 s windows: 2.12 dB/min, 5 dB spread, conductor off. The pad's movement Parameter doesn't change it, which is further evidence that movement doesn't control what it's named for.
- **Implication for the fix:** a beat-rate floor alone may not calm the foundation and drone at short timescales. Their pair levels (unequal, but close) set how deep each beat is, so the fix should look at beat depth as well as rate.

**2026-11-30, new evidence from Sleep.** Soloed in Sleep, the harmonic pad's level moves 1.6–2.8 dB/min (spread 3.6–5.2 dB, 30 s windows) whether movement is 0.5 or 0, with or without Scene level changes, and with chords held for 10 minutes; it dominates the full mix's 1.5 dB/min, 3× Sleep's 0.5 dB/min swell ceiling. Consistent with beating between each tone's detuned oscillator pair, uncontrolled by the movement macro. Details: `sound-design/05`, comment of the same date.

**2026-11-30, later.** The owner hears Sleep as steady, and perceptually weighted the whole mix moves alike in every Mode (1.0–2.0 LU/min). The pad's beating is real but not audible as level movement in Sleep; it stays a question about movement at low settings, not about Sleep's steadiness.

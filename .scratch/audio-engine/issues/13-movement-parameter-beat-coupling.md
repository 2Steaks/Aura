# 13: Tonal Layers' movement Parameter also sets their beat rate

**Status:** needs-triage

**Found in:** ticket 08 (development status, Open investigation).

In the foundation, pads and drone, `movement` scales both the modulation depth and the detune between each oscillator pair. Lower movement means slower beats, which means deeper, minute-long swells: the foundation swings 4.6 dB at 0.06 against 2.4 dB at 0.6. At exactly 0 the pairs phase-lock and sum up to 4 dB louder. The movement macro avoids this by scaling the routes instead, but the Parameter itself, and any Mode that sets it low, has the problem (Sleep's pad sits at 0.15).

- [ ] Give the beat rate a floor (or decouple beating from movement), so lowering movement makes the sound calmer and never louder.
- [ ] Update the "movement 0 holds still" tests to the new meaning, and re-measure the Modes.
- [ ] Listening pass on the foundation and pads at movement 0, 0.15 and 0.6.

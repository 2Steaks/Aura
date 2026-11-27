# 05: Audio QA part 2: character checks

**What to build:** Seam A checks for the problems that make ambient audio fatiguing over hours. Extend the assertion library with a narrow-band spectral resonance detector, a spectral-slope check for noise colour, mono-fold-down level loss and inter-channel correlation, and long-window self-similarity for loop detection. Apply them per mode, including at least one long render per mode that covers its slowest designed variation cycle. Also prove the four modes differ measurably (spectral balance, movement, density), and that each layer can be soloed and muted without changing the others' output.

Spec: `.scratch/qa-audit/spec.md` (stories 2–5, 31–32, 37–42; Long renders).

**Blocked by:** 03 (Audio QA part 1)

**Status:** ready-for-agent

- [ ] Each new assertion is tested against synthetic signals with known defects (a whistling peak, white noise sold as pink, phase-inverted channels, an exact loop)
- [ ] No mode shows persistent narrow resonances above threshold
- [ ] Noise layers match their intended spectral slope and show no periodicity within long renders
- [ ] Every mode passes mono-fold-down loss and minimum correlation limits from its profile
- [ ] Long renders show no audible repetition across the slowest variation cycle
- [ ] Mode-distinctness test fails if two modes collapse into similar output
- [ ] Layer solo/mute independence verified for every layer
- [ ] Long renders live in the audit suite and WAVs are saved for listening
- [ ] Defects fixed with regression tests
- [ ] Verify command passes

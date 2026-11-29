# 05: Audio QA part 2: character checks

**What to build:** Seam A checks for the problems that make ambient audio fatiguing over hours. Extend the assertion library with a narrow-band spectral resonance detector, a spectral-slope check for noise colour, mono-fold-down level loss and inter-channel correlation, and long-window self-similarity for loop detection. Apply them per mode, including at least one long render per mode that covers its slowest designed variation cycle. Also prove the four modes differ measurably (spectral balance, movement, density), and that each layer can be soloed and muted without changing the others' output.

Spec: `.scratch/qa-audit/spec.md` (stories 2–5, 31–32, 37–42; Long renders).

**Blocked by:** 03 (Audio QA part 1)

**Status:** done

- [x] Each new assertion is tested against synthetic signals with known defects (a whistling peak, white noise sold as pink, phase-inverted channels, an exact loop)
- [x] No mode shows persistent narrow resonances above threshold
- [x] Noise layers match their intended spectral slope and show no periodicity within long renders
- [x] Every mode passes mono-fold-down loss and minimum correlation limits from its profile
- [x] Long renders show no audible repetition across the slowest variation cycle
- [x] Mode-distinctness test fails if two modes collapse into similar output
- [x] Layer solo/mute independence verified for every layer
- [x] Long renders live in the audit suite and WAVs are saved for listening
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: Most checks existed from sound-design ticket 02 and the Mode tickets, each proven against synthetic defects there; reused rather than rebuilt. New: the Layer independence test, which found the leak of a Layer muted before play (fixed: levels and Parameters apply at once while nothing sounds).

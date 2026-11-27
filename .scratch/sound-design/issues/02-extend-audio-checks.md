# 02: Extend the audio-checks library

**What to build:** The measurements needed to judge sound design automatically. These add to handoff 1's shared audio-checks library and are used by every mode, transition, macro and sleep timer test. Each check must be proven to catch the defect it targets, not just pass on good audio. Source: `.scratch/sound-design/spec.md` (Testing Decisions).

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Spectral centroid and tilt over time (windowed)
- [x] Band-energy profile compared against a target with a tolerance
- [x] Short-term loudness and integrated loudness
- [x] Stereo width and mono compatibility (mid/side correlation; detects phase cancellation)
- [x] Variation over time: how much the spectral and level envelopes move per window, compared against minimum and maximum rates
- [x] Repetition detector: autocorrelation of long-window feature envelopes flags a loop
- [x] Resonance detector: flags narrow spectral peaks standing well above their neighbours
- [x] Each check is tested against synthetic signals with known defects (a looped buffer, an out-of-phase stereo pair, a resonant whistle, a static signal, a too-bright signal) and passes on clean signals

## Comments

**2026-11-27, resolved.** Extended `src/testing/audio-assertions.ts` with the sound-design measurements; all are documented and exported:

- `spectralCentroidOverTime` (windowed centroid) and `spectralTilt` / `spectralTiltOverTime` (dB per octave from a third-octave power-density regression; flat white, −3 pink, −6 brown).
- `bandProfile` and `assertBandProfileWithin`: named bands (sub/low/low-mid/mid/high) measured from one spectrum, each checked against a target share range.
- `shortTermLoudness` and `integratedLoudness` (BS.1770-style K-weighting recomputed for the buffer's sample rate, 400 ms blocks with 75% overlap, −70 LUFS absolute gate and −10 LU relative gate), plus `assertIntegratedLoudnessWithin`.
- `stereoImage` / `assertStereoWidthWithin` / `assertStereoCorrelationAbove`: side-over-mid width and mid/side correlation, alongside the existing `monoLossDb` / `assertMonoCompatible`.
- `variationOverTime` / `assertVariationWithin`: mean absolute level and centroid change per minute between windows, with min and max bounds, so both "static" and "changes too fast" fail.
- `repetition` / `assertNoRepetition`: a long-range loop detector over a level/centroid/band-balance feature envelope, with slow trends removed before correlation, so one-way evolution cannot look like a loop. Short rhythmic patterns remain `assertNoPeriodicity`'s job.
- The resonance detector already existed with synthetic-defect tests from audio-engine ticket 05; no new implementation was needed, and its Q 1/Q 30 coverage remains in the suite.

Evidence: `src/testing/audio-assertions.test.ts` now has 71 passing tests, including synthetic defects for every new measurement (looped and near-looped buffers, anti-phase stereo, a static tone, a too-fast level step, white/brown/differentiated spectra for tilt, gated near-silence for loudness). Targeted run passes; `tsc -b` passes; ESLint passes on both files. The full suite has 2 failures, both in the parallel engine session's in-progress `src/engine/environmental-texture.test.ts`, not in these files.

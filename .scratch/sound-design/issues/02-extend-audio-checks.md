# 02: Extend the audio-checks library

**What to build:** The measurements needed to judge sound design automatically. These add to handoff 1's shared audio-checks library and are used by every mode, transition, macro and sleep timer test. Each check must be proven to catch the defect it targets, not just pass on good audio. Source: `.scratch/sound-design/spec.md` (Testing Decisions).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Spectral centroid and tilt over time (windowed)
- [ ] Band-energy profile compared against a target with a tolerance
- [ ] Short-term loudness and integrated loudness
- [ ] Stereo width and mono compatibility (mid/side correlation; detects phase cancellation)
- [ ] Variation over time: how much the spectral and level envelopes move per window, compared against minimum and maximum rates
- [ ] Repetition detector: autocorrelation of long-window feature envelopes flags a loop
- [ ] Resonance detector: flags narrow spectral peaks standing well above their neighbours
- [ ] Each check is tested against synthetic signals with known defects (a looped buffer, an out-of-phase stereo pair, a resonant whistle, a static signal, a too-bright signal) and passes on clean signals

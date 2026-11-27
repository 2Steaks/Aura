# 03: Atmospheric foundation layer and modulation system

**What to build:** A wide, slowly breathing foundation bed replaces (or absorbs) the foundation's first layer. It moves: a shared modulation and movement system (slow LFOs, bounded random walks, smoothed noise) drives filter evolution, amplitude drift and stereo movement through a routing table, with depth limits from the soundscape. Evolution is scheduled on the audio clock with lookahead, not with UI timers.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Atmospheric foundation layer implements the layer contract; detuned or spectrally rich sources with gentle low-pass, slow amplitude and filter drift; detune kept within slow-beating ranges
- [ ] Modulation bank: slow LFOs, bounded random walks, smoothed noise; routing table mapping sources to layer parameters with configured depth limits
- [ ] Stereo movement and evolving filter cutoffs driven by the modulation system
- [ ] Lookahead scheduling on the audio clock (parameter automation scheduled ahead, not per-frame)
- [ ] State snapshot exposes movement phase and per-layer activity level
- [ ] Test: foundation soloed (others at zero via the facade) for several minutes passes peak, click, NaN and spectral checks
- [ ] Test: muting the foundation fades it to silence within the smoothing time with no discontinuity
- [ ] Test: stereo movement is measurable over time and stays mono-compatible
- [ ] Test: filter evolution is measurable (spectral centroid changes across windows) while window-to-window change stays below a maximum
- [ ] ADR: audio-clock lookahead scheduling
- [ ] WAV render saved and a listening note added

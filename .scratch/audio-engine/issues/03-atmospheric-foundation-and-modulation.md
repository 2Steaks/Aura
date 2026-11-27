# 03: Atmospheric foundation layer and modulation system

**What to build:** A wide, slowly breathing foundation bed replaces (or absorbs) the foundation's first layer. It moves: a shared modulation and movement system (slow LFOs, bounded random walks, smoothed noise) drives filter evolution, amplitude drift and stereo movement through a routing table, with depth limits from the soundscape. Evolution is scheduled on the audio clock with lookahead, not with UI timers.

**Blocked by:** 02

**Status:** resolved

- [x] Atmospheric foundation layer implements the layer contract; detuned or spectrally rich sources with gentle low-pass, slow amplitude and filter drift; detune kept within slow-beating ranges
- [x] Modulation bank: slow LFOs, bounded random walks, smoothed noise; routing table mapping sources to layer parameters with configured depth limits
- [x] Stereo movement and evolving filter cutoffs driven by the modulation system
- [x] Lookahead scheduling on the audio clock (parameter automation scheduled ahead, not per-frame)
- [x] State snapshot exposes movement phase and per-layer activity level
- [x] Test: foundation soloed (others at zero via the facade) for several minutes passes peak, click, NaN and spectral checks
- [x] Test: muting the foundation fades it to silence within the smoothing time with no discontinuity
- [x] Test: stereo movement is measurable over time and stays mono-compatible
- [x] Test: filter evolution is measurable (spectral centroid changes across windows) while window-to-window change stays below a maximum
- [x] ADR: audio-clock lookahead scheduling
- [x] WAV render saved and a listening note added (numeric note; the human listening pass is still PENDING)

## Comments

**2026-11-27, resolved.** The foundation is a new Layer, `atmospheric-foundation`, beside the pad (which ticket 06 turns into the harmonic pads). It doesn't replace it: the two have different jobs, bed and chord. New pieces:
- the control clock (`src/engine/clock/`, ADR 0007: suspend offline, `ended`-event timer live, values on a fixed grid);
- the modulation bank (`src/engine/modulation/`: 2 LFOs, 2 smoothed-noise drifts, brightness and swell walks within the variation ranges; Layers route them with `signal(routes, scale)`);
- the shared harmonic centre (`src/engine/harmony/`);
- the shared Bloom lifecycle (`layers/bloom.ts`).

The snapshot gains `harmony`, `movement` and `activity`. Levels and sends of 0 now reach exact silence. The master bus got a stop output gate, because exact zero at the stop deadline no longer held once more low-end energy was in the mix. **The node budget is now exactly used (150/150)**, so ticket 04 must consolidate. Known weakness to judge by ear: the foundation is very dark (86% of its energy below 250 Hz).

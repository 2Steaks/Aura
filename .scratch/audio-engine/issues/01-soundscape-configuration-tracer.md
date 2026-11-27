# 01: Soundscape configuration tracer

**What to build:** The engine plays the existing foundation layer from a loaded **Soundscape configuration** instead of hard-coded values. The configuration is typed and validated, so a bad value is clamped instead of producing harsh sound. A neutral default soundscape ships. Controlled-randomness helpers exist so every later generative decision is bounded and seeded. A developer demo view lets the owner start/stop, change the seed, move layer levels and watch the state snapshot. Source: `.scratch/audio-engine/spec.md`.

**Blocked by:** foundation 06 (`.scratch/foundation/issues/06-first-aura-layer.md`)

**Status:** ready-for-agent

- [ ] Typed Soundscape configuration with sections for harmonic vocabulary, frequency profile, modulation character, texture selection, variation ranges, per-layer defaults and space
- [ ] Validation clamps every field to engine-safe bounds
- [ ] Neutral default soundscape defined
- [ ] Soundscape loading exposed through the engine facade (dedicated method or behind set mode; choose the smaller facade and record it in an ADR)
- [ ] Seeded random source extended with bounded random walk, weighted choice without immediate repeats, smoothed value noise and jittered intervals; nothing in the engine uses an unseeded source
- [ ] Foundation layer reads its parameters from the loaded soundscape
- [ ] Developer demo view: start/stop, seed input, per-layer level sliders, live state snapshot readout
- [ ] Test: out-of-range soundscape values are clamped (observable via the state snapshot and output staying within peak/spectral bounds)
- [ ] Test: same seed and schedule give sample-identical renders; different seeds give measurably different renders
- [ ] Glossary: Soundscape configuration, Variation range
- [ ] Changelog updated

# 01: Soundscape configuration tracer

**What to build:** The engine plays the existing foundation layer from a loaded **Soundscape configuration** instead of hard-coded values. The configuration is typed and validated, so a bad value is clamped instead of producing harsh sound. A neutral default soundscape ships. Controlled-randomness helpers exist so every later generative decision is bounded and seeded. A developer demo view lets the owner start/stop, change the seed, move layer levels and watch the state snapshot. Source: `.scratch/audio-engine/spec.md`.

**Blocked by:** foundation 06 (`.scratch/foundation/issues/06-first-aura-layer.md`)

**Status:** resolved

- [x] Typed Soundscape configuration with sections for harmonic vocabulary, frequency profile, modulation character, texture selection, variation ranges, per-layer defaults and space
- [x] Validation clamps every field to engine-safe bounds
- [x] Neutral default soundscape defined
- [x] Soundscape loading exposed through the engine facade (dedicated method or behind set mode; choose the smaller facade and record it in an ADR)
- [x] Seeded random source extended with bounded random walk, weighted choice without immediate repeats, smoothed value noise and jittered intervals; nothing in the engine uses an unseeded source
- [x] Foundation layer reads its parameters from the loaded soundscape
- [x] Developer demo view: start/stop, seed input, per-layer level sliders, live state snapshot readout
- [x] Test: out-of-range soundscape values are clamped (observable via the state snapshot and output staying within peak/spectral bounds)
- [x] Test: same seed and schedule give sample-identical renders; different seeds give measurably different renders
- [x] Glossary: Soundscape configuration, Variation range
- [x] Changelog updated

## Comments

**2026-11-27, resolved.** Soundscapes load through `createEngine({ soundscapes })` keyed by Mode, selected by `setMode` (ADR 0005); no facade method added. Validation in `src/engine/soundscape/validate.ts`, bounds in `SOUNDSCAPE_BOUNDS`, neutral default in `default-soundscape.ts`. The harmonic pad reads roots, chord shape (folded into the voicing register), modulation scales and high cut; the neutral soundscape renders it byte-identically to before. Snapshot gains `soundscape` and `seed`. Helpers in `src/engine/random/controlled.ts`; lint forbids `Math.random` in the engine. Demo view in `src/app/App.tsx`. Not yet done: a person using the demo view in a browser.

# Changelog

All notable changes to AURA are recorded here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). AURA has no published releases yet, so everything sits under *Unreleased* until the first tagged version.

Entries describe what changed for the listener or the developer. Sounds are described by what they sound like, never by claimed effects on the listener.

## [Unreleased]

### Added
- Engine parameter system and layer contract (ticket 05): typed parameters with safe ranges and defaults, clamping of out-of-range values, smoothed `setLayerLevel` and `setParameter`, `setMode` for the four Modes (selection only), a read-only `getState()` snapshot, and an injectable seeded random source (`createRandomSource`) so the same seed renders identically. The test tone is now a Layer with a brightness parameter (an octave partial) and a small seeded detune per note.
- Output safety (ticket 04): a master bus with −20 dB headroom, a compressor-based safety limiter and a soft-clip backstop that holds output under the −1 dBFS ceiling even at +60 dB overdrive. Start now fades in over 3.5 s; stop fades to exact silence within 2.5 s; `dispose()` mutes click-free in 30 ms and leaves the engine inert (safe to call twice).
- Foundation documents: technical architecture (`docs/architecture.md`), roadmap (`docs/roadmap.md`), dependency strategy (`docs/dependency-strategy.md`), development checklist (`docs/development-checklist.md`) and development status (`docs/development-status.md`).
- `GLOSSARY.md` with AURA's core domain language.
- Architecture decision records in `docs/adr/`: engine/UI separation, injected audio context, Vitest browser mode over a Node Web Audio polyfill, and the Tone.js policy.

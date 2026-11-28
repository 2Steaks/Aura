# 03: First end-to-end path: Deep Focus flagship Soundscape

**What to build:** The first mode that actually sounds like itself. Setting Deep Focus through the facade plays a stable, deep, restrained, drone-led Soundscape. Its harmony is open fifths and fourths with no third or only a very soft one, from a narrow set of intervals; it has a single steady texture bed, gentle filtering, and no melodic phrases, pulses or sudden events. This proves the full path: Mode definition and Soundscape preset as data, through set mode, into the engine's layers, checked by offline renders. It doesn't evolve between scenes yet; ticket 04 adds that. Source: `.scratch/sound-design/spec.md`.

**Precondition:** handoff 2's full layer set (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture) and its modulation system, reverb and delay are in place.

**Blocked by:** 02

**Status:** ready-for-human (only the listening pass is left)

- [x] Mode definitions and Soundscape presets exist as typed declarative data; a preset references a Mode definition and narrows its ranges and weights
- [x] Set mode accepts a mode and an optional Soundscape identifier and applies it, without breaking the existing facade behaviour from handoffs 1 and 2
- [x] Pitched material uses just intonation relative to a root drawn from the mode's root range by the seeded random source
- [x] The state snapshot reports the current Soundscape
- [x] Test (long render, fixed seed): peak, click, NaN and silence checks pass
- [x] Test: frequency profile is within Deep Focus bounds; no harsh highs above the shared cap; no excess sub-bass
- [x] Test: no narrow resonances; mono-compatible; integrated loudness within tolerance of the common target
- [ ] WAV excerpt rendered; critical listening notes recorded in the development-status document
- [x] The app shell plays Deep Focus live

## Comments

**2026-11-28, all but the listening item done (not resolved).** `createEngine` takes `presets` and `modes`; `setMode(mode, presetId?)` selects a Preset of that Mode (an unknown id or another Mode's is ignored); the snapshot reports `preset`, the `soundscape` the Layers read and the conductor's `scene`. Evidence: `src/engine/modes/deep-focus.test.ts` (180 s seed 1: healthy, profile, mono, resonance, loudness, root in range, no texture events, no repetition), `src/engine/conductor/conductor-engine.test.ts` (Preset selection) and `src/app/liveEngine.test.ts` (the app's live engine, a real AudioContext in headless Chromium, reports `deep-focus.flagship` and a Scene). The app passes `FLAGSHIP_PRESETS` and `MODE_DEFINITIONS`. **Not yet heard by a person in a browser.** WAV renders: `deep-focus-seed-1-180s`, `deep-focus-evolving-seed-1-900s` (`npm run test:renders`). Critical listening: PENDING.

**2026-11-28, levelled at −20 LUFS.** `output.gainDb` (audio-engine `29ec275`) is set per flagship Preset: Deep Focus +2.4, Creative +2.7, Relax +2.4, Sleep +4.8 dB. Measured with the conductor, 180 s, seeds 1–3: every Mode is within −20.9 to −19.2 LUFS, with peaks −7.0 to −9.9 dBFS (limiter idle). The Mode tests now assert the design's −20 LUFS ±1.5 instead of the loose placeholder range.

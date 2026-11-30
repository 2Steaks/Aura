# 01: Soundscape controls as data

**Status:** resolved

**Blocked by:** none (but finish the in-progress `audio-engine` merge on `beats` first).

A Preset declares the controls it shows; Sound controls renders exactly that list.

- [ ] Add `controls` to `ModePreset` (`src/engine/modes/mode-definition.ts`): an ordered list of `{ kind: 'macros', macros: [...] } | { kind: 'beat' } | { kind: 'colour-field', … } | { kind: 'nature' } | { kind: 'sleep-timer' }`. Validated with the catalogue.
- [ ] Give every existing Preset its list (flagships: their macros, plus `beat` where a Pulse plays, plus `sleep-timer` for Sleep; Soft Noise: `colour-field` in place of `colour`).
- [ ] `SoundControls.tsx` renders from the list only. A test per kind, and one that a Preset without `nature` shows no blender.
- [ ] Per-Soundscape memory generalised from `colour.ts` to any control value (`sound-memory.ts`).

## Comments

**2026-11-30, done.** Simpler than first written: `controls` is a list of names (`SOUNDSCAPE_CONTROLS`), with Colour's range still in `ModePreset.colour`; the sleep timer and volume belong to the app, not to a Soundscape. Nature stays the global overlay for now (ticket 05 moves it), but a Soundscape that doesn't list it silences it. Macros stay remembered per Mode; a macro the Soundscape doesn't show plays at its designed 0.5. Generalising per-Soundscape memory to every control was not needed yet.

# 01: Soundscape controls as data

**Status:** ready-for-agent

**Blocked by:** none (but finish the in-progress `audio-engine` merge on `beats` first).

A Preset declares the controls it shows; Sound controls renders exactly that list.

- [ ] Add `controls` to `ModePreset` (`src/engine/modes/mode-definition.ts`): an ordered list of `{ kind: 'macros', macros: [...] } | { kind: 'beat' } | { kind: 'colour-field', … } | { kind: 'nature' } | { kind: 'sleep-timer' }`. Validated with the catalogue.
- [ ] Give every existing Preset its list (flagships: their macros, plus `beat` where a Pulse plays, plus `sleep-timer` for Sleep; Soft Noise: `colour-field` in place of `colour`).
- [ ] `SoundControls.tsx` renders from the list only. A test per kind, and one that a Preset without `nature` shows no blender.
- [ ] Per-Soundscape memory generalised from `colour.ts` to any control value (`sound-memory.ts`).

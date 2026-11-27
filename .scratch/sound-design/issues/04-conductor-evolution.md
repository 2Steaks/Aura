# 04: Conductor: slow, weighted, non-repeating evolution

**What to build:** Deep Focus keeps evolving over long sessions without ever sounding looped. A conductor moves the Soundscape between scene states (voicing, texture mix, filter targets, modulation depth). It chooses scenes by weight from the preset, excludes recently used ones, varies how long each scene lasts within the mode's range, and makes every change a long ramp. Harmony changes by moving one or two voices at a time, keeping notes in common. Nothing is triggered rhythmically. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Conductor drives scene changes from weighted choices and dwell-time ranges declared in Mode definition and preset data
- [ ] Recently used scenes are excluded, and dwell times vary within the mode's range
- [ ] Harmonic changes move at most one or two voices at a time, on long glides or crossfades
- [ ] Test (multi-minute render): measurable change over time, kept below the mode's maximum rate
- [ ] Test: the repetition detector finds no loop across the render
- [ ] Test: scene changes produce no clicks and no loudness jumps beyond tolerance
- [ ] Test: two different seeds produce different renders that both stay within Deep Focus's frequency profile
- [ ] Test: the same seed produces an identical render
- [ ] Generative weights live in preset data, so handoff 4 can bias them later (no biasing built here)
- [ ] Listening notes updated for an evolving Deep Focus

# 01: Sound design language, mode design sheets, ADRs and glossary

**What to build:** The written sound design language every Soundscape follows, plus a design sheet for each Mode. Someone reading them should understand what makes AURA sound like AURA, how each mode differs in structure (not just in settings), and why each choice was made, before any mode is tuned. Source: `.scratch/sound-design/spec.md`, `plan/handoff-3.md`, `instruction.md`.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Sound design language document covering: just intonation relative to a root note chosen each session; harmony that changes by moving one or two voices at a time; one shared dark, diffuse reverb whose settings vary by mode; delay used only sparingly and diffusely; the shared limits on harsh highs and sub-bass; the common loudness target; procedural (not sampled) textures; and the conductor model of slow, weighted, non-repeating scene changes
- [x] A design sheet for each of the four modes covering all six required aspects (harmonic vocabulary, frequency profile, modulation, textures, movement, variation ranges), plus layer emphasis and the reasoning behind each choice
- [x] Numeric targets (brightness ranges, loudness target, transition times, wind-down lengths) recorded as starting points to refine by ear
- [x] ADRs in `docs/adr/`: just intonation over equal temperament; procedural textures over samples; the conductor model
- [x] `GLOSSARY.md` gains: Mode definition, Conductor, Scene, Macro, Transition, Sleep timer, Wind-down
- [x] Mode descriptions describe character only, with no claims of focus, relaxation or sleep benefits

## Comments

**2026-11-27, resolved (documents only).** Wrote `docs/sound-design-language.md` (tuning, harmony and motion, space, spectral safety, conductor/scene evolution, procedural textures, loudness, macros, transitions, Sleep behaviour, the four-mode summary and out-of-bounds rules) and four design sheets in `docs/modes/`: `deep-focus.md`, `creative.md`, `relax.md`, `sleep.md`. Each sheet covers the six required aspects, layer emphasis, scene archetypes, transition behaviour and a listening checklist, with numeric design targets marked as starting points. Added ADRs 0009 (just intonation), 0010 (procedural textures) and 0011 (conductor/scene model). Added the seven glossary terms and removed the stale "conductor" avoid-note from Generative director. No audio changed, so no listening pass applies. The targets will be reconciled with measurements and listening in tickets 03–12.

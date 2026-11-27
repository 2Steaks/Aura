# 01: Sound design language, mode design sheets, ADRs and glossary

**What to build:** The written sound design language every Soundscape follows, plus a design sheet for each Mode. Someone reading them should understand what makes AURA sound like AURA, how each mode differs in structure (not just in settings), and why each choice was made, before any mode is tuned. Source: `.scratch/sound-design/spec.md`, `plan/handoff-3.md`, `instruction.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Sound design language document covering: just intonation relative to a root note chosen each session; harmony that changes by moving one or two voices at a time; one shared dark, diffuse reverb whose settings vary by mode; delay used only sparingly and diffusely; the shared limits on harsh highs and sub-bass; the common loudness target; procedural (not sampled) textures; and the conductor model of slow, weighted, non-repeating scene changes
- [ ] A design sheet for each of the four modes covering all six required aspects (harmonic vocabulary, frequency profile, modulation, textures, movement, variation ranges), plus layer emphasis and the reasoning behind each choice
- [ ] Numeric targets (brightness ranges, loudness target, transition times, wind-down lengths) recorded as starting points to refine by ear
- [ ] ADRs in `docs/adr/`: just intonation over equal temperament; procedural textures over samples; the conductor model
- [ ] `GLOSSARY.md` gains: Mode definition, Conductor, Scene, Macro, Transition, Sleep timer, Wind-down
- [ ] Mode descriptions describe character only, with no claims of focus, relaxation or sleep benefits

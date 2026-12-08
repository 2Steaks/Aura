---
Status: accepted
---

> Amended by [ADR 0030](./0030-aura-only-imports-sound.md): designing happens in aura-studio; AURA compiles recipes only and no longer takes a nature designer manifest.
>
> Amended by [ADR 0032](./0032-recipes-are-the-source.md): the app reads recipes directly; no compiled file ships.

# Designed Soundscapes, compiled from a manifest and heard through AURA's own engine

Soundscapes are designed outside the app with the `nature-soundscape-designer` skill, auditioned
and tweaked locally, then added with their own title, icon and category. The app gets no mixing
controls for this. Builds on [ADR 0023](./0023-a-library-of-soundscapes-each-with-its-own-controls.md)
and [ADR 0021](./0021-literal-nature-sounds-beside-the-soundscape.md).

## Decision

- **The manifest is the design; a compiled file is what ships.** A Composition Manifest in
  `soundscapes/<id>.manifest.json` (the skill's format, plus an `extensions.aura` block: category,
  title, icon, description, gain) compiles to `src/engine/modes/soundscapes/<id>.aura.json`. The
  build picks up every such file as a Preset (`designedPresets`); no list is edited by hand. A
  test fails if a committed file differs from what its manifest compiles to.
- **AURA plays the design with its own engine, not as rendered audio.** Exported audio would
  loop, weigh hundreds of MB offline, and stay deaf to volume, Sleep's wind-down, battery saver
  and levelling. The compiled file is a recipe: a fixed mix of at most four of the nine Nature
  sources (`NatureScene`), every music Layer silent, no Scenes, no controls but volume and the
  timer. While it plays, the scene replaces the listener's Nature blend, which is kept and
  comes back when another Soundscape plays (the bus glides between them over the transition).
- **Audition goes through the same engine.** `npm run soundscape -- <manifest>` runs the skill's
  checker, compiles, renders the Preset offline through `createEngine` to
  `renders/soundscape-<id>.wav`, and levels it: it measures loudness against the Mode's target
  and writes the gain that lands it there back into the manifest. What the designer hears is
  what the app plays; it also appears in `npm run dev` straight away.
- **Mapping is explicit where it matters.** A layer's `x-aura-source` wins, then its procedural
  generator, then words in its name. Layers on one source sum by power; the loudest four
  sources play. Everything the compiler can't play (recorded species, intrusions, timeline
  phases, event schedules, spatial placement) is reported, never dropped quietly.
- **Nature has its own acceptance profile.** A designed Soundscape keeps its Mode's loudness
  target and every safety bound, and its Mode's spectral shaping (the sources are calibrated
  through it), but not the music's presence ceiling, which broadband rain and water fail by
  nature: high ≤ 15% (the Nature sources' own ceiling), presence ≤ 25%.

## Consequences

- Stage 1 is mixes of the nine synthesised sources. Places that need more (a specific bird, a
  shingle beach) wait for stage 2 (per-source parameters from the manifest: density, distance,
  brightness) and stage 3 (short recorded clips, licence-checked by the skill, played by the stem
  player of ticket 06 with shuffle and crossfade so they never loop).
- Designed Soundscapes play in their category's Mode, and show as a tile with their icon under
  that category on the home screen (ticket 02), and in Menu → Soundscapes.
- The project skill `.claude/skills/aura-studio` (ADR 0026; it replaced `aura-soundscape`) walks the loop: design, compile, listen,
  tweak, verify, commit.

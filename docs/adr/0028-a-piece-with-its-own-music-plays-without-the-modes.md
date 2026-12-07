---
Status: accepted
---

# A piece with its own music plays without the Mode's

Amends [ADR 0027](./0027-soundscape-skills-pieces-played-by-a-port-of-their-engine.md) ("Under the
music"). Closes "standalone pieces outside the music" in manifest-player ticket 10.

## Context

ADR 0027 put every imported piece under its Mode's flagship music, because the pieces were nature:
rain, woodland, a beach. soundscape-skills now composes music into a piece (its ADR-028: a composed
take, owned, looping sample-exactly), and the first such piece, Warm Chords and Birdsong (2026-12-07),
is a warm chord bed with garden birds behind it, signed off by the owner as it is. Under the flagship
it would play two pieces of music at once, in different keys and tempos, and the balance the owner
approved would be gone.

A recipe's bed could already be `silent` (ADR 0026): the Layers off, no Scenes, held to nature's
acceptance profile. Only the import always wrote `flagship`.

## Decision

- **The piece's music, not the Mode's.** A piece that plays a composed take (a catalogue asset with
  `origin: "composed"`) is imported over a silent bed. Every other piece keeps the flagship, as
  ADR 0027 decided. `npm run import-piece -- … --bed flagship|silent` overrides it, and a recipe
  that already names its bed keeps it.
- **What it keeps.** The piece's layer sliders, the master bus (limiter, volume, wind-down, battery
  saver), the Mode's loudness target and the one static levelling gain. What it loses with the
  flagship: the macros and Scenes, as for any recipe without a music bed (ADR 0026).
- **Acceptance.** Nature's profile (ADR 0024), as for any recipe without the flagship.

## Consequences

- A composed piece sounds in AURA as it was signed off, music and all; the owner's A/B against
  soundscape-skills' render compares like with like.
- Such a Soundscape has no intensity, texture or movement control: its layers' sliders are its
  controls. Adding a beat or Nature scene to it stays possible in the recipe, as for any other.
- The decision is the import's default, not a rule in the engine: a recipe may still put a composed
  piece over the flagship if the owner wants both.

---
Status: accepted
---

# A Preset may bring its own Scenes

A Preset (`ModePreset`) may declare `scenes`. When it does, the conductor moves through those in place of its Mode's Scenes, on the Mode's own timing (dwell, ramp, transition time and change ceilings). A Preset without `scenes`, which includes every flagship, behaves exactly as before.

## Context

The second Deep Focus Soundscape, Soft Noise, is a coloured-noise bed over a faint drone with no chords at all. Scene overrides are absolute values merged onto the playing Preset's Soundscape (ADR 0011). Deep Focus's "Open fifth" Scene sets the harmonic pad to 0.95, so under the Mode's Scenes Soft Noise would bring the chords back every few minutes, undoing the Preset's whole character.

## Decision

- `ModePreset.scenes?: readonly SceneDefinition[]`, carried through Preset selection into the conductor: `selected.scenes ?? definition.scenes`.
- The Mode keeps everything that makes it the Mode: timing, transitions, macro defaults, the session curve and its acceptance profile. Only which designed states it moves between changes.
- The explorer lists the playing Preset's own Scenes.

## Consequences

- A Preset can now be designed as a whole, including how it evolves, without sound design reaching into engine code. It's still data.
- Each further Preset is checked against its Mode's acceptance profile and for loops and mono safety (`acceptance.test.ts` and `character.test.ts` run over every Preset). `soft-noise.test.ts` checks that its Scenes are the ones used and never bring the chords back.

## Alternatives considered

- **Scene overrides relative to the Preset** (scale, rather than set, a Layer's level): more general, but it changes how every existing Scene sounds and would need the flagships re-tuned and re-auditioned. Rejected for now.
- **A fifth Mode for noise**: Modes are the product's four designed environments; noise for focus is a Deep Focus Soundscape, not a new environment.
- **Silencing the pad and foundation inside the engine for this Preset**: a special case in engine code, which the architecture forbids (section 2).

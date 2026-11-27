---
Status: accepted
---

# Soundscapes load through `createEngine`, selected by `setMode`

The audio-engine spec lets Soundscape configurations reach the engine either through a new facade method or behind `setMode`. We chose the smaller facade: `createEngine` takes `soundscapes`, an optional Soundscape input per Mode, and `setMode` selects which one plays. A Mode without one plays the neutral default. The facade gains no method, and `EngineSnapshot.soundscape` reports the validated Soundscape in use.

This is the `ModeLibrary` seam architecture §9 already planned for handoff 3. Sound design writes data, the composition root passes it in once, and nothing else changes.

Every input is validated when the engine is created: numbers clamped into `SOUNDSCAPE_BOUNDS`, NaN and ±Infinity replaced by the neutral default's value, ranges ordered, lists capped and never empty, and the result frozen. A bad stored preset can't produce harsh output, and the snapshot shows exactly what the Layers read.

## Considered options

- **`engine.loadSoundscape(input)`**: lets a tool audition an edited Soundscape without creating a new engine. Rejected for now because it adds a method that the UI and personalisation would also have to reason about ("which wins, the mode or the loaded soundscape?"). If live auditioning becomes necessary, a sound-design tool can create a fresh engine, or this ADR gets superseded.
- **A Soundscape argument to `setMode`**: would mix data and selection in one call, and the same Mode could carry different data on each call.

## Consequences

- Loading a Soundscape glides Layer levels and Parameters to its starting values. Its harmonic content is heard from each Layer's next Bloom. A crossfade while playing arrives with audio-engine ticket 09.
- Personalisation (handoff 4) nudges Parameters and, later, generation bias through the facade. It doesn't replace Soundscapes.

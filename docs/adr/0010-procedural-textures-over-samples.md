---
Status: accepted
---

# Procedural textures over recorded samples

AURA's environmental textures — noise beds, glints, grains and distant resonances — are
synthesised at runtime from noise and resonant sources. No recorded samples or field recordings
ship with the app.

## Context

Textures are what make the space feel inhabited, and they are the easiest place to use samples:
a rain loop, a room tone, a wind recording. But AURA is local-first, offline, small and
endlessly varying. Samples conflict with all four goals:

- **Offline and install size**: every minute of high-quality stereo sample is megabytes; the PWA
  has to cache all of it.
- **Variation**: a loop repeats. Listeners notice loops in ambient material faster than in
  music because there is nothing else to mask them. Recording several variants helps, but the
  set is finite and the listener eventually learns it.
- **Licensing and provenance**: field recordings need rights and attribution; AURA's whole
  premise is a self-contained local instrument.
- **Mono and loudness control**: samples arrive with their own spectrum, phase and loudness;
  fitting them into a shared safety envelope is work that synthesis avoids by construction.

The engine already synthesises the noise and texture layers from the same seeded sources as the
rest of the sound, so procedural textures fit the architecture rather than sitting beside it.

## Considered options

- **Recorded sample library (chosen against).** Best realism per unit of effort, but large,
  repetitive, licensed and hard to keep inside the spectral envelope.
- **Procedural synthesis (chosen).** Small, offline, unlimited variation, and every parameter is
  under the engine's control. The cost is that textures are abstract rather than literal: they
  suggest air, rain-like grain or water-like movement without being recognisable field
  recordings.
- **Hybrid: a few samples plus synthesis.** Rejected for now. It adds the sample costs without
  solving repetition (the samples still loop), and the sound design brief explicitly favours an
  abstract, atmospheric identity over realism.
- **Physical modelling.** Attractive for resonances but more CPU and more parameters to tune than
  the texture layer needs.

## Consequences

- The sound design language describes textures by what they evoke, never as literal copies of
  places or weather.
- Texture events are designed as short, soft-attacked, naturally decaying grains with pitch from
  the current harmony, panned and reverbed into the room.
- Textures follow the same spectral safety limits as everything else: filtered, never bright,
  never resonant, and always mono-safe.
- The app remains small and fully offline-capable with no sample assets to cache or license.
- If a future version needs literal field recordings, this is a product and architecture change,
  not a drop-in addition; it would need its own ADR covering size, caching, licensing and
  variation.

---
Status: accepted
---

# Literal nature sounds, synthesised, beside the Soundscape

AURA gets a Nature blender: nine recognisable outdoor sounds (running brook, forest branches,
singing birds, bonfire, wind, rain, night crickets, distant thunder, ocean waves) on a 3×3 grid.
The listener drags one marker across it, and the four sources around the marker blend together.
This amends [ADR 0010](./0010-procedural-textures-over-samples.md), which kept textures abstract.
Literal sounds are now allowed, but only in this blender, and only synthesised unless a
specific source fails the listening bar (see the last section).

## Context

Endel, the benchmark, offers a nature blender, and listeners use one to place the music
somewhere: a room with rain at the window, a fire on a cold night. ADR 0010 deliberately made
the Soundscape's own textures suggestive rather than literal. Its arguments against *recorded
samples* (size, loops, licensing, loudness control) still hold. Its argument against *literal*
sound was about the Soundscape's identity, and the blender doesn't change that. The blender is a
separate, optional bus the listener controls, so the Soundscape stays abstract.

Most of these sources are classic procedural audio and can match recordings when done well:
rain (a dense field of drop transients over a bed), wind (band-limited noise with gusts),
waves (scheduled swell, break and wash envelopes), brook, thunder and fire. Crickets are
straightforward. Birds and creaking branches are hard to synthesise without sounding like toys.

## Decision

- **A Nature bus beside the Layers, not a Layer.** It sums into the mix after the Layers, before
  the sleep timer's wind-down gain and the master bus, so the safety limiter, the Mode's
  spectral guardrail and the wind-down all apply. It has no reverb or delay sends: these sounds
  are outdoors, not in the Soundscape's room.
- **Listener-owned, like volume.** The blend is a facade call (`setNature`), not Soundscape
  data. It survives Mode changes, and personalisation doesn't learn from it yet.
- **Grid geometry lives in the engine** (`src/engine/nature/grid.ts`), so the "at most four at
  once" rule and the equal-power blend are tested once, not reimplemented by every UI. The
  layout is chosen so that every 2×2 cell is a believable place: daytime woodland, a storm over
  the stream, a night camp in the trees, a night coast with a distant storm.
- **Synthesised and seeded.** Each source is synthesised from the engine's seeded Random source
  and noise generators, so renders reproduce sample for sample and the sound never repeats.
  Rain's dense drop field runs in an AudioWorklet with a buffer fallback, the pattern from
  [ADR 0008](./0008-native-first-worklet-for-noise-with-fallback.md). Wind and waves are native
  nodes automated by the control clock.
- **Sources arrive one at a time, judged by ear.** A source joins the grid only once it passes a
  critical listen. Until then its cell shows as not yet available and stays silent. The first
  slice ships rain, wind and waves.

## Consequences

- The engine gains a `nature/` package, one facade method and one snapshot field. Nothing
  existing changes when the blend is off, which is the default, so every existing render and
  acceptance test is unaffected.
- Nature sounds pass through the Mode's guardrail low-pass, so rain is darker in Sleep than in
  Deep Focus. That is intended: the Mode shapes the place.
- Per-Mode limits (thinning attention-grabbing events in Deep Focus, capping thunder in Sleep)
  are left for when birds and thunder arrive, because rain, wind and waves have no sharp events
  to cap.
- **If a source fails synthesis** (birds are the likely case), the fallback is a small set of
  CC0 recordings of single calls, scheduled one at a time at random times, pitches and pan
  positions, never looped. That needs its own ADR covering size, caching and provenance.

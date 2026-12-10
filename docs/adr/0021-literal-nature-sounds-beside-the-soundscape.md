---
Status: accepted, amended by ADR 0023 (Nature is a Soundscape, not an overlay; done in soundscape-library ticket 05) and ADR 0029 (sources from recordings), and by the owner's nine-cell grid design on 2026-12-10
---

# Literal nature sounds, synthesised, beside the Soundscape

AURA gets a Nature blender: nine recognisable outdoor sounds (running brook, wind-blown leaves,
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
straightforward. Birds and creaking branches are hard to synthesise without sounding like toys (forest branches were the grid's first plan for this cell; see below).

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
  Sounds made of many small events (rain, the brook, the fire's crackle, the cricket chorus,
  the birds, the leaves) run in one nature AudioWorklet with a buffer fallback, the pattern from
  [ADR 0008](./0008-native-first-worklet-for-noise-with-fallback.md). Wind, waves, thunder and
  the fire's roar and hiss are native nodes automated by the control clock.
- **Sources arrive in slices, each judged by ear.** A source joins the grid once it is built and
  passes the automated checks, with its listening check recorded as pending in the development
  status; one that fails the listen leaves the grid until it is reworked. Until a source is
  built, its cell shows as not yet available and stays silent. The first slice was rain, wind
  and waves; the second, the brook, thunder, the bonfire and crickets; the third, birds and
  forest branches. Birds are synthesised as a distant chorus, where pitched tones carry well;
  close, complex song is not attempted. By ear, the branches (rustle bursts, creaks and knocks
  over a noise bed) read as static, so that cell became **leaves**: wind through a canopy in
  swishing clumps, with dry leaves skittering on the ground. The doves were dropped from the
  birds, as their low hoots read as an owl.
- **The Mode tempers nature** (`ModeDefinition.natureTrimDb`): sources that pull attention or
  could wake someone sit a few dB further back in Deep Focus and Sleep (birdsong, thunder, the
  fire's pops, skittering leaves, a near cricket). This is level only; event rates are as designed.

## Consequences

- The engine gains a `nature/` package, one facade method and one snapshot field. Nothing
  existing changes when the blend is off, which is the default, so every existing render and
  acceptance test is unaffected.
- Nature sounds pass through the Mode's guardrail low-pass, so rain is darker in Sleep than in
  Deep Focus. That is intended: the Mode shapes the place.
- Per-Mode limits are levels, not event rates: Deep Focus doesn't yet thin the number of pops or
  rolls, only sets them back. If listening finds them still too present, the next step is a
  per-Mode event-rate scale passed to the builders.
- **If a source fails synthesis** (birds are the likely case), the fallback is a small set of
  CC0 recordings of single calls, scheduled one at a time at random times, pitches and pan
  positions, never looped. That needs its own ADR covering size, caching and provenance.

## Amendment: the owner's grid design (2026-12-10)

The owner fixed the nine cells in this order:

```
Lake     Leaves   Morning
Fire     Wind     Rain
Night    Thunder  Ocean
```

The source ids, sounds, recordings and gains are unchanged; the ids keep the sounds they were
built for (`brook` is shown as Lake, `birds` as Morning, `crickets` as Night, `waves` as Ocean).
The four 2×2 places are now a lakeside camp in a breeze, a woodland morning in the rain, a fire on
a windy night with thunder far off, and a coast in a storm. The first-run marker still opens on
rain, now at `x 1, y 0.5`; a saved marker keeps its raw x/y and re-points to the new cell under it,
as it did after the 2026-12-07 swap. The labels and glyphs live in the app (`NATURE_NAMES`,
`NATURE_ICONS`); the geometry stays in `grid.ts`.

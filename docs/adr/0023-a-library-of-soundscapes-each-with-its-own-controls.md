---
Status: accepted
---

# A library of Soundscapes, each with its own controls

The home screen becomes four categories (ADHD, Sleep, Focus, Relax), each a Mode, each showing
its Soundscapes as a grid of icons. A Soundscape declares which controls it shows, as data.
This amends [ADR 0021](./0021-literal-nature-sounds-beside-the-soundscape.md) and
[ADR 0010](./0010-procedural-textures-over-samples.md).

## Decision

- **Controls are Soundscape data.** A Preset lists its controls (`macros`, `beat`,
  `colour-field`, `nature`, `sleep-timer`); Sound controls renders exactly that list. Values are
  remembered per Soundscape.
- **Nature is a Soundscape, not an overlay.** ADR 0021 made the blend listener-owned and
  global, like volume. It is now a Soundscape of its own with no music Layers and only the
  blender. The Nature bus, grid, sources, Mode trims and synthesis-first rule are unchanged; the
  global `setNature` overlay is retired, and a saved overlay blend migrates into the Nature
  Soundscape's remembered setting.
- **Recorded music is allowed as re-sequenced stems.** ADR 0010 rejected recorded samples for
  size, loops, licensing and loudness. Stems answer each: phrases we compose ourselves (no
  licensing), short and precached within a per-Soundscape budget (size), shuffled and
  cross-faded on a seeded schedule over a generative bed so no sequence repeats audibly
  (loops), and normalised at build time then passed through the master bus and limiter
  (loudness). Long fixed tracks are not used.
- **Creative is removed.** It isn't one of the four categories, and keeping a hidden Mode
  means keeping its tests, tuning and personalisation weights for nothing. Stored references to
  it are migrated on load and on import (sessions keep their history but are re-labelled;
  favourites of Creative Soundscapes are dropped with a one-time notice; its profile weights are
  discarded).

## Consequences

- Listeners can no longer lay nature under a music Soundscape. If that is missed, a music
  Soundscape may declare a `nature` control of its own; that is a new decision, not a revival
  of the global overlay.
- The offline cache grows with each recorded Soundscape; the precache e2e suite measures it.
- Renders of stem Soundscapes are reproducible per Seed only if stem order and timing come from
  the seeded Random source.

# 01: A grid source can play a recorded piece

**Status:** done (2026-12-07)

**Blocked by:** none

The Nature bus gets a recorded voice beside the Bloom one: one manifest player per mapped source, kept for the bus's life, started and stopped as a Bloom is (same hold, same fade), sharing the app's piece fetch (`engine.setPieceFetch` also reaches nature). A source plays the imported piece named `nature-<source>` (`src/engine/nature/recordings.ts`); importing is the switch, and a source whose piece isn't imported (or is a draft in production) keeps its synthesis.

- [x] Tests with a test piece (`src/engine/nature/recorded-source.test.ts`): starts when weighted, released after the hold, resumes where it stopped, silent without a fetch, Mode trim and level apply, click-free drag across it, stop fades to silence.

## Comments

**2026-12-07, done.** `nature-bus.ts`: a source is a voice, a Bloom lifecycle (synthesis) or a manifest player (recording) made with the bus, started and stopped at the same moments. `setFetch`, `setBank`, `setWindDown` reach every player; the engine's `setPieceFetch` and the wind-down now reach nature. `NatureState.recorded` lists the recorded sources. Resuming where it stopped is the player's own `start` (tested there). Same day, at the owner's request: rain and crickets swapped on the grid (rain bottom centre, crickets top right); the default marker follows rain.

# 07: Favourites and anchors

**What to build:** I can favourite the current soundscape and later replay it so it sounds recognisably like what I saved, while still evolving naturally. Combinations I rate highly become anchors that AURA occasionally drifts back towards, preserving what I liked without collapsing into a single repeated state.

**Blocked by:** 05

**Status:** implemented (manual browser check PENDING)

- [x] Facade adds, removes and lists favourites (fingerprint, mode, saved date); adding a favourite counts as a positive signal
- [x] Replaying a favourite goes through the engine facade using the stored mode, seed and parameter state
- [x] Highly rated fingerprints become anchors in the preference bias, according to a documented threshold
- [x] The generator visits anchors only occasionally and within the exploration floor
- [x] Shell exposes favourite, a favourites list and replay
- [x] Engine test: replaying a favourite produces a fingerprint matching the saved one at start
- [x] Engine test: with anchors present, a long render still shows ongoing variation (does not converge to a static state) and passes safety assertions
- [x] Facade test: removing a favourite removes its signal and any anchor derived only from it

## Comments

**2026-11-28, implemented.**

- **Favourites.** Stored in IndexedDB (database version 3), with fingerprint, Mode, Preset, macros and bias. `applyFavourite` replays through the facade on an engine created with the saved Seed; the demo replays via `setLiveSeed(seed, configure)`.
- **Signals.** A favourite votes like a like (0.3), for its dimensions and its textures.
- **Anchors.** Derived from ratings and favourites, with the documented threshold, radius and cap.
- **Decision: anchors are visited at session start, not drifted to within a session.** About one session in four, deterministically from the session id. A within-session drift would need audio-clock scheduling of the macro glides (which are main-thread) to stay sample-deterministic. Documented in `docs/personalisation-model.md`.
- **Not done:** the manual check in the browser.

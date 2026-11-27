# 07: Favourites and anchors

**What to build:** I can favourite the current soundscape and later replay it so it sounds recognisably like what I saved, while still evolving naturally. Combinations I rate highly become anchors that AURA occasionally drifts back towards, preserving what I liked without collapsing into a single repeated state.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] Facade adds, removes and lists favourites (fingerprint, mode, saved date); adding a favourite counts as a positive signal
- [ ] Replaying a favourite goes through the engine facade using the stored mode, seed and parameter state
- [ ] Highly rated fingerprints become anchors in the preference bias, according to a documented threshold
- [ ] The generator visits anchors only occasionally and within the exploration floor
- [ ] Shell exposes favourite, a favourites list and replay
- [ ] Engine test: replaying a favourite produces a fingerprint matching the saved one at start
- [ ] Engine test: with anchors present, a long render still shows ongoing variation (does not converge to a static state) and passes safety assertions
- [ ] Facade test: removing a favourite removes its signal and any anchor derived only from it

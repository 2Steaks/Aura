# 05: No audible looping

**What to build:** Every mode keeps evolving across a long session with no audible cycle. Rework the variation sources (chord choice, modulation rates, texture scheduling) to use incommensurate periods and seeded irregular timing. Texture events get randomised gaps with a minimum spacing. Variation stays inside each mode's character. Remove any layer or texture that still sounds artificial, rather than keeping it.

**Blocked by:** 01, 02

**Status:** done (listening pending)

- [x] An audit test renders each mode for a long, minutes-long window at several seeds and confirms no strong autocorrelation peak in the loudness or spectral-centroid envelopes beyond the minimum lag
- [x] Texture events never fire on a fixed interval; a test confirms inter-onset intervals vary and respect the minimum spacing
- [x] Mode character holds across the long render (frequency envelope from 04, or its interim ranges, still met throughout)
- [ ] Repetitive or artificial items from the baseline listening log are resolved or removed, with removals recorded in the changelog
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: `src/engine/modes/character.test.ts`. Found that the low end wasn't centred at maximum movement and added mono bass below 100 Hz on the master bus. The listening items need a person.

# 04: Output safety and lifecycle: headroom, limiter, fades, dispose

**What to build:** AURA can never clip or start and stop abruptly. The master output stage has deliberate headroom and a safety limiter as the last line of defence. Start fades in, stop fades out to silence, and dispose releases the engine cleanly.

**Blocked by:** 03

**Status:** resolved

- [x] Master bus: master gain with headroom → safety limiter → destination
- [x] Start fades in over a documented attack time; stop fades out to silence over a documented release time
- [x] Test: start renders with no discontinuity and a smooth level rise
- [x] Test: stop reaches silence within the release time with no discontinuity
- [x] Test: with all inputs driven to maximum, output peak never exceeds the ceiling
- [x] Test: dispose stops all sound and leaves the engine unusable/inert without errors; calling it twice is safe
- [x] Gain staging documented so the limiter is normally inactive

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Verified all items:

- `src/engine/master-bus.ts`: master gain with headroom → `DynamicsCompressorNode` limiter → soft-clip backstop → destination, with a meter tap; the sub-sonic high-pass was added by the foundation review.
- Fade-in and fade-out times are documented in `docs/architecture.md` §5.3 and implemented in `src/engine/fade-envelope.ts`.
- `src/engine/engine.test.ts`: smooth fade-in rise; fade-out to true silence within the release time; peak ceiling with every input at maximum drive; dispose silences click-free, leaves the engine inert, is safe twice and safe when never started.
- Gain staging, including why the limiter is normally idle, is documented in `docs/architecture.md` §5.1.

# 07: Smooth transitions and fades

**What to build:** Every change the listener makes is a glide, never a jolt. Mode switches use an equal-power crossfade that feels like the room morphing. Intensity, texture and movement changes glide smoothly. Play blooms in and pause settles out. The Sleep fade-out and sleep timer end with a long, imperceptible fade to silence.

**Blocked by:** 03

**Status:** done

- [x] An audit test covers every mode-to-mode switch (all 12 ordered pairs): no discontinuity, and short-term loudness neither dips nor bumps beyond tolerance across the crossfade
- [x] An audit test confirms min-to-max and max-to-min jumps of intensity, texture, movement and master volume produce no discontinuity
- [x] An audit test confirms play fades in and pause fades out with no discontinuity
- [x] An audit test confirms the sleep timer ends in silence with a monotonic loudness decline and no discontinuity
- [x] Fade lengths and curves are recorded as design constants
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Built on the QA audit's transition matrix and the personalisation suites; added the sleep fade's steady decline, the fades table, and the extreme-profile check against each Mode's envelope and loudness reach.

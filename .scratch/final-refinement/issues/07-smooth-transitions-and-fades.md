# 07: Smooth transitions and fades

**What to build:** Every change the listener makes is a glide, never a jolt. Mode switches use an equal-power crossfade that feels like the room morphing. Intensity, texture and movement changes glide smoothly. Play blooms in and pause settles out. The Sleep fade-out and sleep timer end with a long, imperceptible fade to silence.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] An audit test covers every mode-to-mode switch (all 12 ordered pairs): no discontinuity, and short-term loudness neither dips nor bumps beyond tolerance across the crossfade
- [ ] An audit test confirms min-to-max and max-to-min jumps of intensity, texture, movement and master volume produce no discontinuity
- [ ] An audit test confirms play fades in and pause fades out with no discontinuity
- [ ] An audit test confirms the sleep timer ends in silence with a monotonic loudness decline and no discontinuity
- [ ] Fade lengths and curves are recorded as design constants
- [ ] Typecheck, lint, tests and build pass

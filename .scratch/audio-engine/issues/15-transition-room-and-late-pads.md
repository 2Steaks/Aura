# 15: Transitions: the room doesn't move, and the pads can arrive late

**Status:** needs-triage

**Blocked by:** the listening pass on the transition renders (tickets 09 and 11).

**Found in:** ticket 09.

- The room (one convolver) keeps the old Mode's reverb until the next start after silence, so a live switch between a small room and a large one keeps the old size.
- The pads' transition chord waits for a chord change already under way, or one already announced. So it can start up to about 28 s after the rest of the sound has moved, against 10–20 s transitions.

- [ ] Listen to `transition-neutral-to-contrast-seed-1` and to Mode-to-Mode transitions (sound-design ticket 09).
- [ ] If the room matters: cross-fade between two convolvers for a transition's length only (a temporary second convolver, measured against the budget), or glide the damping and delay settings live.
- [ ] If the late pads matter: let the director retract an announced chord that hasn't begun (the pads would need to cancel its scheduled voices).

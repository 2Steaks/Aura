# 15: Transitions: the room doesn't move, and the pads can arrive late

**Status:** needs-triage

**Blocked by:** the listening pass on the transition renders (tickets 09 and 11).

**Found in:** ticket 09.

- The room (one convolver) keeps the old Mode's reverb until the next start after silence, so a live switch between a small room and a large one keeps the old size.
- The pads' transition chord waits for a chord change already under way, or one already announced. So it can start up to about 28 s after the rest of the sound has moved, against 10–20 s transitions.

- [ ] Listen to `transition-neutral-to-contrast-seed-1` and to Mode-to-Mode transitions (sound-design ticket 09).
- [ ] If the room matters: cross-fade between two convolvers for a transition's length only (a temporary second convolver, measured against the budget), or glide the damping and delay settings live.
- [ ] If the late pads matter: let the director retract an announced chord that hasn't begun (the pads would need to cancel its scheduled voices).

## Comments

**2026-11-28, from sound design's 12-pair transition measurements:** Deep Focus → Creative shows a +1.6 LU short-term bump in the first ~3 s after the switch, with the conductor's first Scene deferred to the transition's end. 3 s windows: −18.8 before, then −17.4 and −17.2 across the switch, −19.7 by +5 s. The other 11 pairs are within ~1 LU. Candidate causes:
- the old and new foundation/drone Blooms share identical pitches when the root is kept, so they aren't uncorrelated and can add in phase as the cross-fade starts;
- the Layer level and Parameter glides start at the switch instant.

- [ ] Measure each Layer soloed through that transition to find which one surges.
- [ ] If it's correlated Blooms: offset the new Bloom's pair phases or detunes, or keep a Bloom whose pitch content is unchanged (no cross-fade when the root and the Layer's pitches stay).

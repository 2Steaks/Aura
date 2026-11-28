# 12: Low-band crowding and a dull top end in the default mix

**Status:** needs-triage

**Blocked by:** the human listening pass (ticket 11). Confirm by ear before changing the voicing.

**Found in:** ticket 11's numeric inspection of `renders/reference-*` (Seed 1, 2.9 Hz band resolution).

The full neutral mix puts 64% of its energy at 60–250 Hz and 30% at 250–800 Hz, against 2.8% at 800 Hz–4 kHz and 0.04% above 4 kHz (centroid 262 Hz). Three Layers stack in the same octave and a half:

| Layer, soloed | 60–250 Hz | 250–800 Hz | Centroid |
| --- | --- | --- | --- |
| Foundation | 83% | 16% | 171 Hz |
| Drone | 79% | 6% (and 14% below 60 Hz) | 149 Hz |
| Pads | 41% | 57% | 323 Hz |

The design calls for dark and warm, but this much stacking risks a muddy, closed sound with little presence, especially on headphones at low volume. The development status already noted "the low end is heavy" after ticket 04.

- [ ] Listen: is the full mix muddy or dull, or warm as intended?
- [ ] If muddy: separate the registers. Options: raise the foundation's voicing or thin its root, high-pass the foundation above the drone, or lower the drone body's upper partials. Then measure each Layer's band profile again.
- [ ] If dull: consider a small lift in the 1–3 kHz presence band through Layer voicing (not the master tilt), within the 7% high-band guardrail.

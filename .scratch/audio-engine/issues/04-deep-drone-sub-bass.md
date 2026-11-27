# 04: Deep drone and sub-bass layer

**What to build:** A grounded, physically present low end. A root-anchored drone with an optional fifth, a mono sub component, and a gently harmonic upper component, so bass is still perceived on phone speakers and small headphones. Controlled and never boomy on good headphones. A high-pass at the configured low-cut stops subsonic energy from eating headroom.

**Blocked by:** 03

**Status:** resolved

- [x] Drone layer implements the layer contract; root from the harmonic vocabulary, optional fifth
- [x] Sub component kept mono; upper harmonic/saturated component carries perceived bass
- [x] High-pass at the soundscape's low-cut
- [x] Routed through the modulation system for slow drift
- [x] Test: drone soloed passes peak, click, NaN checks over a long render
- [x] Test: sub-band energy stays within configured limits; subsonic energy below low-cut is negligible
- [x] Test: energy present in the upper-harmonic band (bass perceptible without sub reproduction)
- [x] Test: mute fades smoothly to silence
- [x] WAV render saved and a listening note added (numeric note; the human listening pass, including the phone-speaker listen, is still PENDING)

## Comments

**2026-11-27, resolved.** `src/engine/layers/deep-drone.ts`:
- a mono sub sine an octave below the shared root;
- a harmonic body (harmonics 2–10, no fundamental) that carries the bass on small speakers;
- an optional fifth;
- a high-pass at `frequency.lowCutHz`;
- movement routed through the bank (body filter, body level, swell), with no pitch drift.

The first balance was too loud and too sub-heavy, and was corrected before commit (numbers in the development status). The node budget was raised from 150 to 175 with the reasoning in architecture §11: consolidating the pad now would be thrown away by ticket 06, and the real-cost caps are unchanged. Conditions: ticket 06 designs to the budget, and ticket 10 measures real load. Still to do: a listening pass, including on a phone speaker.

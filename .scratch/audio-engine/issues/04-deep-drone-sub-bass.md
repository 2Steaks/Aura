# 04: Deep drone and sub-bass layer

**What to build:** A grounded, physically present low end. A root-anchored drone with an optional fifth, a mono sub component, and a gently harmonic upper component, so bass is still perceived on phone speakers and small headphones. Controlled and never boomy on good headphones. A high-pass at the configured low-cut stops subsonic energy from eating headroom.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Drone layer implements the layer contract; root from the harmonic vocabulary, optional fifth
- [ ] Sub component kept mono; upper harmonic/saturated component carries perceived bass
- [ ] High-pass at the soundscape's low-cut
- [ ] Routed through the modulation system for slow drift
- [ ] Test: drone soloed passes peak, click, NaN checks over a long render
- [ ] Test: sub-band energy stays within configured limits; subsonic energy below low-cut is negligible
- [ ] Test: energy present in the upper-harmonic band (bass perceptible without sub reproduction)
- [ ] Test: mute fades smoothly to silence
- [ ] WAV render saved and a listening note added (including a phone-speaker listen)

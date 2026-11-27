# 09: Mode transitions

**What to build:** Switching mode never jolts the listener. Set mode runs a crossfade lasting roughly 10–20 seconds, adapted to the modes involved; transitions into Sleep and Relax are slower. Harmony moves one or two voices at a time towards the new mode while layers, frequency balance and reverb crossfade. Changing mode again during a transition changes direction smoothly from wherever it currently is. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** ready-for-agent

- [ ] Set mode runs the transition internally; the UI never coordinates crossfades
- [ ] Transition length depends on the modes involved
- [ ] The state snapshot reports transition progress
- [ ] Test: every ordered mode pair (12) switches with no click and no loudness jump beyond tolerance
- [ ] Test: a mode change mid-transition is click-free and ends in the newly requested mode
- [ ] Test: during a transition there are no harmonic clashes beyond tolerance (the resonance and roughness checks stay clean)
- [ ] WAV renders of representative transitions, at least Creative→Sleep and Sleep→Deep Focus, with listening notes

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

## Comments

**2026-11-28, engine side landed in audio-engine ticket 09 (that session's report, not yet verified here).**
- `setMode` while playing is now a transition lasting the longer of the two Modes' `transitionSeconds`.
- The root is kept if the new Soundscape offers it; otherwise it moves to the nearest pitch class.
- The pads voice-lead through a director transition chord, which obeys the two-voice limit.
- Foundation, drone, noise and texture cross-fade to new Blooms on equal-power curves.
- The room does not cross-fade (one convolver); it changes only in silence.
- The snapshot reports `transition {startsAt, endsAt, progress}`.

Sound-design risks to check here:
- **Late pads.** The transition chord waits for a chord change already under way, so the pads can arrive up to ~28 s after the other Layers. That's longer than any Mode's 10–20 s transition. Listen for whether that reads as a staggered, natural arrival or as the harmony lagging behind.
- **Noise-bed loudness surge.** The engine session measured brown-only noise about 9 dB louder than the neutral colour mix. An equal-power fade into a much louder Layer rises at up to 1.7 dB/s. The flagships differ in brown share: Deep Focus 0.6, Sleep 0.7, Relax 0.25, Creative 0.15. So Creative/Relax ↔ Deep Focus/Sleep is the pair to test first, and per-Layer levels need gain-matching across Modes (ticket 08) before this ticket's loudness-jump test means anything.
- **The room doesn't change while playing.** Creative's 6.5 s and Relax's 8 s rooms against Deep Focus's shorter room arrive only after the next stop, so "the room shortens" in the design sheets doesn't happen live yet.

# 09: Mode transitions

**What to build:** Switching mode never jolts the listener. Set mode runs a crossfade lasting roughly 10–20 seconds, adapted to the modes involved; transitions into Sleep and Relax are slower. Harmony moves one or two voices at a time towards the new mode while layers, frequency balance and reverb crossfade. Changing mode again during a transition changes direction smoothly from wherever it currently is. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** ready-for-human (only the listening pass is left)

- [x] Set mode runs the transition internally; the UI never coordinates crossfades
- [x] Transition length depends on the modes involved
- [x] The state snapshot reports transition progress
- [x] Test: every ordered mode pair (12) switches with no click and no loudness jump beyond tolerance
- [x] Test: a mode change mid-transition is click-free and ends in the newly requested mode
- [x] Test: during a transition there are no harmonic clashes beyond tolerance (the resonance and roughness checks stay clean)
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

**2026-11-28, flagship transitions tested.** `src/engine/modes/transitions.test.ts` covers all 12 ordered pairs of flagships (seed 1). Each plays Mode A, switches at 40 s and settles by 90 s; the transition is judged against the same render's settled stretches either side.
- **Every pair:** clean and click-free, and arrives in the new Mode and Preset with no transition pending.
- **Level steps:** adds at most +0.54 dB to the largest 1 s step (limit 1 dB).
- **Loudness:** the loudest 3 s window is within 2 LU of the louder side. 11 pairs are within ±1 LU; Deep Focus → Creative reaches +1.48 LU.
- **Harmony:** the roughest 4 s window is within 1.5× the rougher side (worst 1.40×, Sleep → Relax). The new `roughness()` check (Sethares' dissonance model over spectral peaks) reads a minor second over 5× a fifth and ignores level.
- **Change of mind:** Deep Focus → Sleep, redirected to Creative 8 s in, is click-free, adds no step, and ends in Creative.

Fixed on the way: the new Mode's conductor began its first Scene at the switch. Its level/Parameter ticks and its `bus.follow` cut the transition's long glides short (about 0.9 LU of the Deep Focus → Creative surge). A transition's conductor now waits for `transition.endsAt` (`ConductorOptions.startAt`), and the snapshot's `scene` is null until then.

Open:
- **The remaining +1.5 LU bump** in the first seconds of Deep Focus → Creative is engine-side, logged in audio-engine ticket 15. The engine session suspects common tones in the old and new foundation/drone Blooms summing in phase when the root is kept.
- **Listening.** Renders `transition-creative-to-sleep-seed-1` and `transition-sleep-to-deep-focus-seed-1` (`npm run test:renders`). Listen for the late pads, the noise-bed change between brown-heavy and light Modes, and the room not changing live.

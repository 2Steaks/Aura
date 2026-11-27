# 11: Sleep timer, wind-down and fade-out on stop

**What to build:** Playback can end on its own without waking anyone. An optional sleep timer, controlled through the facade and scheduled on the audio clock, ends with a wind-down lasting several minutes and scaled to the timer's length. Over the wind-down the sound gets quieter, darker and slower together, then reaches true silence and the engine stops. Separately, stop in any mode accepts an optional long fade-out. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] Facade: set the sleep timer (duration), cancel it, extend it; scheduled on the audio context clock
- [ ] Wind-down: level ramps to silence while the high-frequency cutoff lowers and modulation slows; the engine then stops
- [ ] Stop accepts an optional fade-out duration
- [ ] The state snapshot reports the sleep timer's remaining time and wind-down state
- [ ] Test (offline, short timer): wind-down begins at the scheduled audio time; level, brightness and change over time fall steadily (within smoothing tolerance); silence is reached by the end; the engine is stopped
- [ ] Test: cancelling or extending mid-wind-down recovers smoothly with no click
- [ ] Test: stop with a long fade reaches silence at the specified time with no click
- [ ] Limitation documented: iOS Safari and other browsers may suspend audio when backgrounded or locked, and handoff 6 owns that lifecycle
- [ ] WAV of a full wind-down and listening notes recorded

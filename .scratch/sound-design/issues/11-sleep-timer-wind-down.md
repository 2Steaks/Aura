# 11: Sleep timer, wind-down and fade-out on stop

**What to build:** Playback can end on its own without waking anyone. An optional sleep timer, controlled through the facade and scheduled on the audio clock, ends with a wind-down lasting several minutes and scaled to the timer's length. Over the wind-down the sound gets quieter, darker and slower together, then reaches true silence and the engine stops. Separately, stop in any mode accepts an optional long fade-out. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05

**Status:** ready-for-human (only the listening pass is left)

- [x] Facade: set the sleep timer (duration), cancel it, extend it; scheduled on the audio context clock
- [x] Wind-down: level ramps to silence while the high-frequency cutoff lowers and modulation slows; the engine then stops
- [x] Stop accepts an optional fade-out duration
- [x] The state snapshot reports the sleep timer's remaining time and wind-down state
- [x] Test (offline, short timer): wind-down begins at the scheduled audio time; level, brightness and change over time fall steadily (within smoothing tolerance); silence is reached by the end; the engine is stopped
- [x] Test: cancelling or extending mid-wind-down recovers smoothly with no click
- [x] Test: stop with a long fade reaches silence at the specified time with no click
- [x] Limitation documented: iOS Safari and other browsers may suspend audio when backgrounded or locked, and handoff 6 owns that lifecycle
- [ ] WAV of a full wind-down and listening notes recorded

## Comments

**2026-11-28, implemented (listening pending).**
- **Facade:** `setSleepTimer(seconds)`, `extendSleepTimer(seconds)`, `cancelSleepTimer()` and `stop(fadeSeconds?)`. Stop clamps to 2.5–120 s; without a duration it uses the Mode definition's `stopFadeSeconds` (Sleep 20 s) or the engine's 2.5 s. The snapshot gains `sleepTimer {endsAt, remaining, windDownFrom, progress}` and `windDown` (0–1).
- **Decisions:** `src/engine/sleep/wind-down.ts`, ticked on the control clock (audio time). The wind-down is 20% of the timer, clamped to 2–5 minutes and never longer than the timer. One progress value drives everything together:
  - level linear in dB to −60 dB, on a gain after the dry/wet sum (exactly 1 otherwise, so other renders don't change);
  - the master high-cut log-gliding towards 1.5 kHz;
  - modulation rate to 40%, through the same `audible()` view personalisation uses, so a Scene change or transition can't undo it mid-way.

  At the end, a short stop takes the floor to exact silence. A start after a finished wind-down resets to full.
- **Recovery:** a cancel or extend sends progress back at a limited rate, 0.75 dB a second (60 dB in 80 s). The first version recovered 60 dB in 20 s, and the facade test caught a 3.7 dB-per-second surge.
- **Evidence:**
  - `src/engine/sleep/wind-down.test.ts`: length clamp, targets, steady schedule, single stop, smooth cancel and extend, reset.
  - `src/engine/sleep-timer.test.ts`, Sleep flagship. A 150 s timer winds down from exactly 30 s, is halfway at 90 s, quieter in every 10 s window, more than 30 dB down before the end, darker at the end, and exactly silent after the stop with `playing` false. Cancel and extend mid-wind-down are click-free with no 1 s step beyond the material's own + 1 dB, back near the earlier level. A 30 s stop is silent at exactly 30 s, still sounding 3 s before, falling throughout. Sleep's own stop is silent after 20 s.
- **App:** the seed swap passes the short fade explicitly, so a Sleep swap stays a quick cross-fade.
- **Limitation, documented** in docs/modes/sleep.md and the sound-design language: browsers, iOS Safari especially, may suspend audio when backgrounded or locked. Handoff 6 owns that lifecycle; nothing here promises background playback.
- **Open:** the WAV of a full wind-down and listening notes (render `sleep-wind-down-seed-1-150s` under `npm run test:renders`; a real 15-minute timer's 3-minute wind-down is the case to judge). Sleep's sheet asks whether 20% is too short for a 15-minute timer.

# 10: Accurate session and sleep timers

**What to build:** The session timer stays accurate across pause, resume and backgrounding, so session history can be trusted. Setting a session or sleep timer takes a couple of taps from the main screen.

**Blocked by:** 09

**Status:** done

- [x] Elapsed time comes from audio-context time and wall-clock checkpoints, not from counting intervals
- [x] An end-to-end test confirms the timer advances only while playing and stays within tolerance across a pause and resume
- [x] An end-to-end test confirms a hidden-then-visible page doesn't corrupt elapsed time
- [x] A session or sleep timer can be set in at most two taps from the main screen; when the sleep timer ends, it uses the fade from 07 if available
- [x] Recorded session durations in history match the timer
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Elapsed time is banked per stretch of playing from the wall clock (the audio clock stops when the context is suspended, so it can't measure a session across a pause); a pause within `PAUSE_GRACE_MS` continues the session. The timer tests run in the component seam with a controlled clock (the e2e checks real time over a short stretch: `e2e/features.test.ts`).

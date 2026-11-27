# 10: Accurate session and sleep timers

**What to build:** The session timer stays accurate across pause, resume and backgrounding, so session history can be trusted. Setting a session or sleep timer takes a couple of taps from the main screen.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] Elapsed time comes from audio-context time and wall-clock checkpoints, not from counting intervals
- [ ] An end-to-end test confirms the timer advances only while playing and stays within tolerance across a pause and resume
- [ ] An end-to-end test confirms a hidden-then-visible page doesn't corrupt elapsed time
- [ ] A session or sleep timer can be set in at most two taps from the main screen; when the sleep timer ends, it uses the fade from 07 if available
- [ ] Recorded session durations in history match the timer
- [ ] Typecheck, lint, tests and build pass

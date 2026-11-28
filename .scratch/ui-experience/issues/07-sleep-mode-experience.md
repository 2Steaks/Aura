# 07: Sleep Mode experience

**What to build:** In Sleep Mode, the sleep timer and fade-out controls sit right on the Listening view. While the timer runs, the time remaining is shown, and you can extend or cancel it. The UI dims further, controls hide sooner and the visualisation frame rate drops. Default sleep timer duration and fade-out length are set in Settings. The timer and fade-out run in the engine; the UI only uses the facade's sleep-timer entry points. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 02, 04, 05

**Status:** done (manual check pending)

- [x] Sleep timer and fade-out controls appear on the Listening view only in Sleep Mode
- [x] Time remaining shown from the state snapshot, with extend and cancel actions
- [x] Sleep Mode applies a dimmer theme, a shorter auto-hide delay and a lower visualisation frame-rate cap
- [x] Default timer duration and fade-out length in Settings, persisted
- [x] Timer completion ends the Session (recorded as in 06)
- [x] App-root tests: setting a timer calls the facade; remaining time updates from snapshots; extend and cancel call the facade; auto-hide is shorter in Sleep
- [ ] Manually verified: the fade-out at timer end is smooth and inaudible as a step
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented. "Fade-out length" is the wind-down length, which the engine already designs (20% of the timer, 2–5 minutes). Rather than add a second fade, `setSleepTimer` takes an optional wind-down length within the same clamp, so a listener's choice can never make the ending abrupt. The start button uses the Settings default instead of a row of durations, to keep the night view to one control.

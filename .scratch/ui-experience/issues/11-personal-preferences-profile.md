# 11: Personal preferences (Profile)

**What to build:** A Personal preferences overlay that shows the learned Profile in plain language (for example "you tend to prefer low movement in Relax"), along with the signals behind each preference (ratings, Session durations, Mode choices). You can pause or turn off learning, set how strongly personalisation influences the sound, and reset the Profile after confirming. Everything goes through the personalisation interface. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 05, 06

**Status:** done

- [x] Plain-language preference summaries from the personalisation interface
- [x] For each preference, the contributing signals are visible
- [x] Learning pause/off toggle and influence-strength control, persisted
- [x] Reset Profile with a confirmation step
- [x] App-root tests: a seeded Profile renders the expected summaries; toggling learning and changing strength call the interface; reset requires confirmation and clears the Profile
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-29: Implemented. Summaries, signals, Undo, Lock, the learning switches and resets existed in the personalisation facade (handoff 4); the influence strength did not, so `setStrength` was added there (applied to the bias, never to the evidence; three steps in the UI rather than a fine control, since the difference between 0.6 and 0.65 can't be heard reliably). Reset uses an inline confirmation rather than a modal, so play/pause stays reachable.

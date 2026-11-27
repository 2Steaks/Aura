# 11: Personal preferences (Profile)

**What to build:** A Personal preferences overlay that shows the learned Profile in plain language (for example "you tend to prefer low movement in Relax"), along with the signals behind each preference (ratings, Session durations, Mode choices). You can pause or turn off learning, set how strongly personalisation influences the sound, and reset the Profile after confirming. Everything goes through the personalisation interface. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 05, 06

**Status:** ready-for-agent

- [ ] Plain-language preference summaries from the personalisation interface
- [ ] For each preference, the contributing signals are visible
- [ ] Learning pause/off toggle and influence-strength control, persisted
- [ ] Reset Profile with a confirmation step
- [ ] App-root tests: a seeded Profile renders the expected summaries; toggling learning and changing strength call the interface; reset requires confirmation and clears the Profile
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated

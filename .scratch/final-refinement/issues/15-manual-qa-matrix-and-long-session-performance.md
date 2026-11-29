# 15: Manual test checklist and long-session performance

**What to build:** Real-device evidence for everything automation can't reach, recorded honestly. Fix any critical issue it finds before this ticket closes.

**Blocked by:** 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14

**Status:** ready-for-human

- [ ] A test checklist in the development-status document covers iOS Safari (browser and home-screen PWA), Android Chrome, desktop Chrome, desktop Safari and Firefox, with date, device, browser version and outcome per row
- [ ] Each row covers first-tap audio, mode switching, play/pause, timers, offline launch, backgrounding and lock screen, and headphone/Bluetooth device changes
- [ ] A long session (at least one hour) on a mid-range phone and a laptop shows no memory growth trend and acceptable CPU; the measurements are recorded
- [ ] A final critical listening pass per mode is recorded against the baseline from 01
- [ ] No critical errors remain; anything non-critical is listed as a known limitation

## Comments

- 2026-11-29: The checklist matrix is in `docs/development-status.md` ("Device test matrix"), every row PENDING; the steps are `docs/qa/manual-checklist.md`. The checkbox for the matrix existing is left unticked until rows hold real results. Status stays `ready-for-human`.

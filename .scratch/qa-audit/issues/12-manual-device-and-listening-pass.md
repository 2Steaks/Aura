# 12: Manual device and listening pass

**What to build:** The human verification that automation can't do honestly. Write a repeatable manual checklist and run it on real hardware. iOS Safari (installed PWA and in-browser) and Android Chrome: first-tap unlock, phone call, notification and Siri interruption and resume, app switching and backgrounding, lock screen, headphone and Bluetooth route changes (no blast or break), sleep timer with the screen locked, and battery over a one-hour session. Desktop Chrome, Safari and Firefox smoke run. VoiceOver pass on iOS and macOS. Critical listening to every mode and every transition WAV (from 04 and 05) and live playback on headphones, laptop speakers and a phone speaker, recorded in a listening log. Record everything in the browser support matrix, with browser versions and devices.

Spec: `.scratch/qa-audit/spec.md` (stories 44, 50, 53–56, 65; Manual device checklist).

**Blocked by:** 04 (Transition matrix), 05 (Audio QA part 2), 08 (Offline and PWA), 10 (Audio lifecycle automated)

**Status:** ready-for-human

- [x] Manual checklist written so it can be rerun in handoff 8
- [ ] iOS Safari (PWA and browser) and Android Chrome checklist run and results recorded
- [ ] Desktop Chrome, Safari and Firefox smoke run recorded
- [ ] VoiceOver pass on iOS and macOS recorded
- [ ] Critical-listening log covers every mode and transition on three playback devices
- [ ] Browser support matrix complete, with versions, devices and results
- [ ] Every failure logged as an issue with severity; subjective sound notes flagged for handoff 8

## Comments

- 2026-11-29: The checklist is `docs/qa/manual-checklist.md`. No device, VoiceOver or listening run was possible for the agent; the desktop engines were exercised only through Playwright (versions in the development status). Everything else here needs a person.

# 12: Device verification, docs and decision records

**What to build:** Everything handoff 6 claims is verified on real devices and recorded honestly. Anything not verified is listed as unverified, and known platform limitations appear in both the docs and the app's help text.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11

**Status:** ready-for-human (device verification)

- [ ] Device test log in the development-status document, with OS and browser versions, for iOS Safari (in a tab and installed to the Home Screen), Chromium desktop and Chromium Android
- [ ] Verified on device: first-tap unlock, silent switch, phone call/Siri interruption, lock screen, backgrounding, AirPods connect and disconnect, offline launch, install, export via share sheet, import, reset, update prompt
- [x] WebKit Playwright smoke run noted, but not counted as iOS verification
- [x] Known limitations (iOS background audio, storage eviction, Audio Session API support) recorded in the development-status document and in-app help text
- [x] ADRs from tickets 04, 08 and 11 present; dependency strategy entries for `idb` and `vite-plugin-pwa` present
- [x] GLOSSARY.md gains: Local Store, Audio Lifecycle controller, Playback state, Export file, Quality tier, Device-change policy
- [x] Changelog updated
- [x] Typecheck, lint, tests, e2e and build pass
- [ ] The person verifying (human, or an agent with device access) is recorded; if no device was available, the gap is stated explicitly rather than ticked

## Comments

- 2026-11-29: Everything that doesn't need a device is done: the test log (all unverified), limitations in docs and app, ADRs 0014–0017, glossary, dependency entries, changelog, and an opt-in WebKit smoke. No iPhone or Android was available to the agent, so the device checks are left open and stated as such; the log's "Verified by" says nobody yet.

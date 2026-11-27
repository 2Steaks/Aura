# 12: Device verification, docs and decision records

**What to build:** Everything handoff 6 claims is verified on real devices and recorded honestly. Anything not verified is listed as unverified, and known platform limitations appear in both the docs and the app's help text.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11

**Status:** ready-for-agent

- [ ] Device test log in the development-status document, with OS and browser versions, for iOS Safari (in a tab and installed to the Home Screen), Chromium desktop and Chromium Android
- [ ] Verified on device: first-tap unlock, silent switch, phone call/Siri interruption, lock screen, backgrounding, AirPods connect and disconnect, offline launch, install, export via share sheet, import, reset, update prompt
- [ ] WebKit Playwright smoke run noted, but not counted as iOS verification
- [ ] Known limitations (iOS background audio, storage eviction, Audio Session API support) recorded in the development-status document and in-app help text
- [ ] ADRs from tickets 04, 08 and 11 present; dependency strategy entries for `idb` and `vite-plugin-pwa` present
- [ ] GLOSSARY.md gains: Local Store, Audio Lifecycle controller, Playback state, Export file, Quality tier, Device-change policy
- [ ] Changelog updated
- [ ] Typecheck, lint, tests, e2e and build pass
- [ ] The person verifying (human, or an agent with device access) is recorded; if no device was available, the gap is stated explicitly rather than ticked

# 11: PWA install and offline playback

**What to build:** Automated proof that AURA installs as a PWA and plays fully offline after the first load.

**Blocked by:** 09

**Status:** done

- [x] An end-to-end test confirms the manifest is valid and the required icons resolve
- [x] An end-to-end test confirms the service worker registers and controls the page
- [x] An end-to-end test confirms that after one online load, a reload with the network disabled renders the app and starts audio
- [x] Fonts and assets load from the app's own origin while offline
- [x] Any gaps found are fixed, not just documented
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Covered by the QA audit's offline suites in three engines; no gaps found.

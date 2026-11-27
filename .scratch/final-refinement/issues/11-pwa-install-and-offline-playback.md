# 11: PWA install and offline playback

**What to build:** Automated proof that AURA installs as a PWA and plays fully offline after the first load.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] An end-to-end test confirms the manifest is valid and the required icons resolve
- [ ] An end-to-end test confirms the service worker registers and controls the page
- [ ] An end-to-end test confirms that after one online load, a reload with the network disabled renders the app and starts audio
- [ ] Fonts and assets load from the app's own origin while offline
- [ ] Any gaps found are fixed, not just documented
- [ ] Typecheck, lint, tests and build pass

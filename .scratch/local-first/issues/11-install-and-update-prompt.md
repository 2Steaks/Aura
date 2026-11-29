# 11: Install experience and update prompt

**What to build:** A listener can install AURA. iOS Safari gets brief Add to Home Screen guidance only where it applies, and Chromium offers an unobtrusive install option in settings. A new version of AURA never reloads or swaps code mid-soundscape; the update is offered only while playback is stopped, or on next launch.

**Blocked by:** 06, 07

**Status:** done (manual check pending)

- [x] iOS install guidance shown only in iOS Safari when not running standalone; dismissible, and the dismissal remembered
- [x] Chromium install option in settings using the deferred install prompt; no nagging banner
- [x] Waiting service worker activates only when the user accepts the update prompt; the prompt is offered only while playback state is not playing, or on next launch
- [x] Offline indicator shown only where it matters, never implying the app needs a connection
- [x] e2e: a newer service worker waits and doesn't activate while playing; accepting the prompt while stopped activates it
- [x] ADR: service-worker update strategy
- [x] Typecheck, lint, tests, e2e and build pass

## Comments

- 2026-11-29: Implemented in `src/app/pwa.ts` without `workbox-window`: the page watches its registration for a waiting worker and sends `SKIP_WAITING` when the listener accepts. The update e2e rebuilds `dist/` with a build stamp (`AURA_BUILD`) mid-test and rebuilds it plain afterwards.

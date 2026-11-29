# 09: Startup, play/pause and mode switching, end to end

**What to build:** Opening AURA feels calm and deliberate. The last-used mode and settings are ready before the play control activates, and the first tap unlocks audio and starts the fade-in immediately. Switching mode while playing crossfades in place; switching while paused just selects the mode. Introduce the Playwright end-to-end seam against the production preview build to prove these flows.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Playwright runs against the production preview build in Chromium, and in WebKit where supported; CLAUDE.md lists the end-to-end command and how to run a single spec
- [x] The page exposes a read-only engine state snapshot for tests (playing state, current mode, audio-context state), with no extra control surface
- [x] An end-to-end test confirms the app reaches a ready state with the last-used mode preselected
- [x] An end-to-end test confirms the first tap results in a running audio context and a playing state
- [x] End-to-end tests confirm play/pause toggles state, mode switching while playing keeps playing in the new mode, and switching while paused stays paused
- [x] No uncaught console errors during these flows
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: `e2e/startup.test.ts` in three engines; the hook reports the context state. Fixed `playing` being reported before the context ran (Firefox, WebKit). Single spec: `node --test e2e/startup.test.ts` after `npm run build`.

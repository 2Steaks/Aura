# 13: Exploration, favourites and persistence

**What to build:** Exploring soundscapes feels smooth and low-commitment. A variation can be previewed briefly without harshly interrupting the session, and a soundscape can be saved as a favourite in one action. Preferences, favourites and the last-used mode survive a reload.

**Blocked by:** 09

**Status:** done

- [x] Previewing a soundscape in the explorer crossfades rather than cutting, and returns to the session if not committed
- [x] A soundscape can be favourited in one action from the main screen and from the explorer
- [x] An end-to-end test confirms preferences, favourites and the last-used mode persist across reload
- [x] An end-to-end test confirms a favourited soundscape can be reopened and plays
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Preview uses the engine's own Mode transition (a cross-fade, checked in `transition-matrix.test.ts`). The naming sheet was removed for one-tap saving; naming is Rename in Favourites. `e2e/favourites.test.ts`. A WebKit-only flake in the new e2e was a tap before the app had rendered; the suite now waits for readiness.

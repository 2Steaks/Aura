# 12: Data stays local

**What to build:** Verified proof that no personal data leaves the device. The data screen states plainly that data lives only on this device and does not sync, and that export/import is how a profile moves between devices.

**Blocked by:** 09

**Status:** done

- [x] An end-to-end test runs a full scripted session (start, switch through all modes, adjust controls, rate, favourite, export data) and fails on any request outside the app's own origin
- [x] An end-to-end test confirms export produces a file, and importing it on a fresh profile restores preferences, favourites and history
- [x] An end-to-end test confirms reset clears personal data
- [x] The privacy and data screen copy states local-only storage and no sync, and explains export/import
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: `e2e/local-data.test.ts`. Found and fixed: the view didn't follow an imported Mode until reload.

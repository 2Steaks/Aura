# AURA integration and QA audit

Handoff 7, completed 2026-11-29 by Claude (agent), with no access to phones or to a person's ears. Everything automated below was run; everything that needs a device or listening is marked **not run**, never passed.

## Summary

- **Automated evidence is broad**: about 690 component, engine and audio tests (`npm run verify`), end-to-end suites against the production build in Chromium 159, Firefox 159 and WebKit 27.2, and a slow audit suite (`npm run audit`) with full parameter sweeps and performance measures.
- **Six defects were found and fixed**, each with a regression test:
  1. Firefox: playing after a pause during a Mode change failed, because of a stop time Firefox rejects.
  2. A Layer muted before play leaked faintly while the sound faded in.
  3. Delete all my data left the default settings stored.
  4. Sleep dimmed its text below readable contrast.
  5. "+15 min" had an accessible name that didn't match its label.
  6. Playback and Mode changes weren't announced to screen readers.
- **Not yet verified**: every device check (iPhone, Android, desktop Safari, VoiceOver), live CPU on a phone, and the human listening pass. Until those are done, AURA is verified in browsers and offline renders, not on the devices or by ear.

## Feature verification matrix

| Feature | Verified by | Result | Evidence |
| --- | --- | --- | --- |
| Four Modes, each distinct | Offline renders, measured distances | Pass | `src/engine/modes/distinctness.test.ts`, `e2e/features.test.ts` (each Mode plays, three engines) |
| Play and pause, fades, rapid toggling | Browser e2e, engine renders | Pass | `e2e/playback.test.ts` (40 taps, three engines), `src/engine/transition-matrix.test.ts` |
| Mode switches without a jolt | Offline renders, all 12 pairs | Pass | `src/engine/transition-matrix.test.ts` (audit), `src/engine/modes/transitions.test.ts` |
| No clipping, balance per Mode | Offline renders, full macro sweep | Pass | `src/engine/modes/acceptance.test.ts` (64 corners + 8 random per Mode) |
| Sound controls and volume | Browser e2e, engine renders | Pass | `e2e/features.test.ts`, `src/engine/macros.test.ts`, `src/engine/volume.test.ts` |
| Layers independent | Offline renders | Pass after fix | `src/engine/layer-independence.test.ts` |
| Advanced sound design, overrides | Component, engine | Pass | `src/app/advanced/advanced.test.tsx`, `src/engine/overrides.test.ts` |
| Session timer | Browser e2e (real time), component (controlled clock) | Pass | `e2e/features.test.ts`, `src/app/history/sessions.test.tsx` |
| Sleep timer and wind-down | Engine renders, component, backgrounding | Pass | `src/engine/transition-matrix.test.ts`, `src/app/listening/sleep.test.tsx`, `src/app/backgrounding.test.tsx` |
| Preferences persist | Browser e2e on real IndexedDB | Pass | `e2e/persistence.test.ts` (three engines) |
| History | Browser e2e, component | Pass | `e2e/persistence.test.ts`, `src/app/history/sessions.test.tsx` |
| Feedback → personalisation | Personalisation suites, engine renders | Pass | `src/personalisation/*.test.ts`, `src/engine/preference.test.ts` |
| Learning controls, strength, reset | Component, browser e2e | Pass | `src/app/profile/profile.test.tsx`, `e2e/persistence.test.ts` |
| Favourites | Component | Pass | `src/app/favourites/favourites.test.tsx` |
| Export, import, delete | Browser e2e, personalisation | Pass after fix | `e2e/persistence.test.ts`, `src/personalisation/transfer.test.ts` |
| Offline and install | Browser e2e | Pass (installability Chromium only) | `e2e/offline.test.ts`, `e2e/offline-engines.test.ts` |
| Updates never cut the sound | Browser e2e | Pass | `e2e/update.test.ts` |
| No network use | Network guard on every e2e page | Pass | `e2e/preview.ts` `guardNetwork` |
| Lifecycle: interruptions, recovery | Browser e2e, engine, component | Pass | `e2e/lifecycle.test.ts`, `src/app/lifecycle.test.ts`, `src/engine/interrupt.test.ts` |
| Device change, lock screen, one tab | Component (scripted signals) | Pass; device behaviour not run | `src/app/signals.test.ts` |
| Accessibility | axe, keyboard, targets, announcements | Pass after fixes | `src/app/a11y.test.tsx`, `src/app/settings-screen/settings.test.tsx` |
| No claims of effects | Copy and rendered-screen sweeps | Pass | `src/app/tokens.test.ts`, `src/app/settings-screen/settings.test.tsx` |
| Performance | Budgets | Pass | `docs/performance-baseline.md` |
| On iPhone, Android, desktop Safari; VoiceOver | Manual checklist | **Not run** | `docs/qa/manual-checklist.md` |
| Sound, by ear | Critical listening | **Not run** | `docs/qa/manual-checklist.md` |

## Audio

Per-Mode acceptance profiles (`src/engine/modes/acceptance.ts`) hold at defaults and across every macro corner: true peak under −1 dBFS everywhere and under −5 dBFS at defaults, the limiter idle at defaults, bass, sub-sonic and treble within each Mode's limits. Every transition is click-free with no loudness jump beyond the material's own. Each Layer adds exactly itself. Resonance, noise colour, mono compatibility and repetition checks from the sound-design phase all pass. Subjective quality is untested until someone listens.

## Lifecycle, browsers, accessibility, performance

See the development status (milestone M7, tickets 06–11), `docs/known-limitations.md` and `docs/performance-baseline.md`.

## Audit suite run

`npm run audit`, 2026-11-29, on the development machine:

- Tests with `AURA_AUDIT=1` (full sweeps): **78 files passed, 1 skipped; 703 tests passed, 6 skipped**, in 1280 s.
- Production build: passed.
- End-to-end, Chromium 159, Firefox 159 and WebKit 27.2 (playback, features, persistence, offline, lifecycle, update) and the audit suite (performance): **48 passed, 0 failed, 0 skipped**.
- Exit code 0.

`npm run verify` (the fast suite) passes as well; see the development status for the latest counts.

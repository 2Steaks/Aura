# 02: First end-to-end path: scaffold, a minimal engine you can start and stop, an offline test, and the app shell

**What to build:** The thinnest complete path through AURA. A project that typechecks, lints, tests and builds with one command. A minimal engine facade, created with an injected audio context, that can start and stop a quiet tone through a master gain. An offline-render test, running in a real browser, that proves the facade makes sound under a peak ceiling. A bare app shell where tapping start unlocks audio and plays the engine live. Source: `.scratch/foundation/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Repo initialised with git; React + strict TypeScript (no implicit any) + Vite project scaffolded
- [x] Lint and format checks configured
- [x] Vitest browser mode (Chromium via Playwright) runs tests against the browser's real offline audio context
- [x] One command runs typecheck, lint, tests and production build; documented command to run a single test file
- [x] Engine facade exists with no React/DOM imports, accepts an injected base audio context, and exposes at least start and stop
- [x] Offline-render test drives the facade through start, renders several seconds, and asserts the output is non-silent and below a peak ceiling
- [ ] App shell has a single start/stop control; the live audio context is created/resumed on the user gesture (works on iOS Safari's first tap)
- [ ] Manually verified: start produces audible sound in desktop Chrome
- [x] CLAUDE.md updated with the real build, lint, test and single-test commands

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Ticked the items backed by repo evidence:

- `package.json`: `npm run verify` = typecheck, lint, tests, production build; single-file test command documented.
- `tsconfig.app.json`: strict TypeScript with `noImplicitAny`.
- `vite.config.ts`: Vitest browser mode, headless Chromium via Playwright, real offline audio context.
- `src/engine/engine.ts`: facade with an injected `BaseAudioContext`, `start` and `stop`; `eslint.config.js` forbids React/DOM imports in `src/engine/`.
- `src/engine/engine.test.ts`: offline render through the facade, non-silent and below the peak ceiling.
- `src/app/App.tsx`: single start/stop control; `src/app/liveEngine.ts` creates and resumes the context synchronously inside the gesture.
- `CLAUDE.md`: real build, lint, test and single-test commands.

Left open:

- **iOS Safari first tap**: the gesture path is implemented and exercised in headless Chromium (`src/app/liveEngine.test.ts`), but not on real iOS hardware. Device verification is scheduled in handoff 6.
- **Manual desktop-Chrome listening**: no person has yet heard the shell in a browser; `docs/development-status.md` records this as PENDING.

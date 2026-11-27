# 02: First end-to-end path: scaffold, a minimal engine you can start and stop, an offline test, and the app shell

**What to build:** The thinnest complete path through AURA. A project that typechecks, lints, tests and builds with one command. A minimal engine facade, created with an injected audio context, that can start and stop a quiet tone through a master gain. An offline-render test, running in a real browser, that proves the facade makes sound under a peak ceiling. A bare app shell where tapping start unlocks audio and plays the engine live. Source: `.scratch/foundation/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Repo initialised with git; React + strict TypeScript (no implicit any) + Vite project scaffolded
- [ ] Lint and format checks configured
- [ ] Vitest browser mode (Chromium via Playwright) runs tests against the browser's real offline audio context
- [ ] One command runs typecheck, lint, tests and production build; documented command to run a single test file
- [ ] Engine facade exists with no React/DOM imports, accepts an injected base audio context, and exposes at least start and stop
- [ ] Offline-render test drives the facade through start, renders several seconds, and asserts the output is non-silent and below a peak ceiling
- [ ] App shell has a single start/stop control; the live audio context is created/resumed on the user gesture (works on iOS Safari's first tap)
- [ ] Manually verified: start produces audible sound in desktop Chrome
- [ ] CLAUDE.md updated with the real build, lint, test and single-test commands

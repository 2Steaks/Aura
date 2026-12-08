# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

AURA is a personal, local-first generative ambient audio app (a self-built alternative to Endel). All eight handoffs have been worked through (final refinement, handoff 8, done except the checks only a person can make: device runs and critical listening, recorded as PENDING in `docs/development-status.md`). The engine is in `src/engine/` (no React/DOM; sound design as data in `src/engine/modes/`), the preference model and Local Store in `src/personalisation/`, the React app and its Audio Lifecycle controller in `src/app/`, end-to-end suites in `e2e/`, and shared test support in `src/testing/`. Start with `docs/architecture.md` and `docs/audio-engine.md`; the user-facing docs are `docs/install.md` and `docs/user-guide.md`. Planning material:

- `instruction.md`: the overarching instruction that takes priority over everything else. Optimise for the quality of the finished listening experience, not for the quickest implementation. Four exceptional sound environments beat twenty mediocre ones. Think like an audio product designer and sound engineer. Challenge weak design decisions and explain trade-offs.
- `plan/handoff-1.md` … `handoff-8.md`: a phased brief, worked through in order:
  1. Master brief: product principles, stack, first task (architecture doc, roadmap, directory structure, dependency strategy, dev checklist, all *before* building)
  2. Audio engine
  3. Sound design for the four modes
  4. Local personalisation engine
  5. UI and product experience
  6. Local-first storage, PWA and offline, audio lifecycle
  7. Integration and QA audit
  8. Final refinement

Read the handoff for the current phase before starting work in that area.

## Commands

Uses npm. On a fresh machine, run `npm install` then `npx playwright install chromium` (tests run in real headless Chromium).

- `npm run verify`: typecheck, lint, tests, production build, then the end-to-end suite against that build. This is what "verified" means.
- `npm run dev`: Vite dev server for the app shell.
- `npm run build`: production build into `dist/`.
- `npm run e2e`: build, then the end-to-end suite (`e2e/`, Node's test runner driving Playwright's Chromium against Vite's preview server): offline boot and play, no external requests, precache completeness, manifest and installability. `npm run e2e:run` skips the build. One spec: `node --test e2e/startup.test.ts` (it builds its own `dist-e2e`).
- `npm run audition`: renders every Mode's flagship at Seeds 1–3 for 2 min and Seed 1 for 15 min into `renders/audition-*.wav`, with measurements in `renders/audition-*-measurements.json` (the refinement baseline; about 10 minutes).
- **AURA only imports sound (ADR 0030).** Every piece is designed, made and signed off in `../soundscape-skills` (its `aura-studio` skill), which hands over one zip per piece. To make or change a sound, work there, never here.
- `npm run import-piece -- <piece>.aura.zip [--draft] [--no-render] [--no-compare] [--no-verify]`: the whole import, deterministic, no questions: checks the package, encodes its recordings into `public/pieces/`, writes the piece's data and conformance fixtures, the recipe from the package's `aura` block (a Nature source gets none), compiles and levels it, compares AURA's render with the studio's and runs `npm run verify`. Needs `uv` and `ffmpeg`. A refusal goes back to the studio.
- `npm run soundscape -- soundscapes/<id> [--listen] [--seconds N]`: compiles a recipe (as the import writes it) into `src/engine/modes/soundscapes/<id>.aura.json`, renders it through the engine with its recordings to `renders/soundscape-<id>.wav` and levels its loudness (ADR 0026).
- The beat's hits and recorded sets are made by soundscape-skills' `tools/aura/` (ADR 0030) and written into this checkout.
- `npm run audit`: the slow QA audit (handoff 7): every test with `AURA_AUDIT=1` (tests marked audit-only run their full sweeps), then the build and every e2e suite including `e2e/audit/`. The e2e suites run in Chromium, Firefox and WebKit where Playwright has them installed (`npx playwright install firefox webkit`), skipping the others.
- `npm run e2e:webkit`: an opt-in smoke run of the build in Playwright's WebKit (needs `npx playwright install webkit`). Not iOS verification.
- `npm run typecheck`: `tsc -b` over the app and config projects (strict).
- `npm run lint`: ESLint plus a Prettier check. `npm run format` rewrites formatting.
- `npm test`: all tests once (Vitest browser mode, Chromium via Playwright, real `OfflineAudioContext`).
- Single test file: `npx vitest run src/engine/engine.test.ts`. Add `-t "<test name>"` to run one test.
- `npm run test:renders`: the same tests, but every render passed to `saveRender()` (from `src/testing/wav.ts`) is written to the gitignored `renders/` as a 32-bit float WAV for critical listening. Normal test runs write nothing. It sets `AURA_WRITE_RENDERS=1`, which also works with a single file: `AURA_WRITE_RENDERS=1 npx vitest run src/engine/engine.test.ts`.
- Audio assertions for judging renders live in `src/testing/audio-assertions.ts` (peak, RMS, clicks, NaN/Inf/denormal, silence, spectral balance). Their thresholds are named, documented constants there; tune them in that one place.

## Planned stack

React + TypeScript + Vite, Web Audio API (native nodes and AudioWorklet preferred where they give better control; Tone.js only where it clearly helps), IndexedDB, PWA. Avoid unnecessary dependencies. Fonts and assets must be local, because the app has to work offline.

## Architecture intent (from the brief)

- **Audio engine** (the heart of the product): AudioContext lifecycle → master gain with clipping and level safeguards → independently controllable layers (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture), plus a modulation system (LFOs, routing, stereo movement, reverb/delay). Variation uses *controlled* randomness within designed ranges, changes slowly, and never loops audibly. No clicks, pops, harsh highs or abrupt level changes.
- **Modes**: Deep Focus, Creative, Relax and Sleep. Each must have its own harmonic vocabulary, frequency profile, modulation, textures and variation ranges, not just different frequency or volume settings. Sleep also needs fade-out and a sleep timer.
- **Personalisation**: explainable weighted-preference model (no ML, no cloud), fed by ratings, mode choices, session durations and texture/intensity/movement preferences. It nudges how sound is generated. Users can inspect, export, import and reset their data.
- **Storage**: IndexedDB for preferences, presets, session history, feedback and the profile. localStorage only for small, non-sensitive UI preferences. Never imply cross-device sync.
- **Audio lifecycle**: handle autoplay restrictions, suspension and resume, device changes and mobile backgrounding (iOS Safari especially). Don't promise background playback that browsers prevent.
- **UI**: minimal and atmospheric (dark navy, deep blue, muted violet, subtle cyan accents). The visualisation is organic, flowing and driven by audio parameters, not EQ bars. Mobile layout is designed for iPhone-sized screens; desktop exposes the deeper sound-design controls.

## Hard constraints

- Never claim scientific effects (measuring brain activity, improving concentration).
- Never claim a feature works without testing it. A feature isn't done just because its UI exists.
- After implementation: run the TypeScript check, tests and production build, and resolve errors.
- Maintain a changelog and a development-status document.
- Don't replace working features unnecessarily.

## Agent skills

### Issue tracker

Issues and specs live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), recorded as a `Status:` line in each issue file. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

# 11: Audio parameter reference and listening sign-off

**What to build:** The engine phase is finished and handed to sound design (handoff 3) with facts and an honest verdict. A complete audio parameter reference documents every facade parameter, macro, layer parameter and soundscape configuration field. Reference WAVs exist for the full mix and each layer soloed. A critical listening pass is recorded, judged against `instruction.md`, with known weaknesses stated.

**Blocked by:** 09, 10

**Status:** ready-for-human (everything except the listening pass is done)

- [x] Audio parameter reference: every facade parameter, macro, layer parameter and soundscape field with range, default, unit, smoothing time and audible effect
- [x] Glossary and ADR set reviewed for completeness (Soundscape configuration, Generative director, Macro, Space stage, Voice, Texture event, Variation range, Quality tier; the four ADRs from the spec)
- [x] WAV references rendered: default soundscape full mix (several minutes) and each layer soloed
- [ ] Critical listening pass recorded (numeric critique recorded; human listening PENDING) in the development-status document, including known weaknesses and anything that sounds synthetic, thin or fatiguing
- [x] Any listening-pass defects either fixed or logged as new issues
- [x] Typecheck, lint, tests and production build all pass via the single verification command
- [x] Changelog updated; no scientific or cognitive claims anywhere

## Comments

**2026-11-28, everything but the listening done.**

- **Parameter reference.** `docs/audio-parameter-reference.md`, with values taken from the code.
- **Reference renders.** From `src/engine/reference-renders.test.ts`, run with `npm run test:renders` only: full mix 300 s, each Layer 180 s.
- **Glossary and ADRs.** Reviewed; nothing missing.
- **Claims sweep.** Clean.
- **Numeric critique.** Recorded in the development status under "Engine sign-off", ranked: low-band crowding, movement coupling, texture audibility, transitions, synthetic and fatigue risks.
- **Defects found.** Logged as tickets 12–15 instead of being fixed blind.

**What's left: the human listening pass.** No person has listened to any engine audio yet, so the engine is not signed off. This ticket stays open (ready-for-human) until that pass is recorded in the listening log.

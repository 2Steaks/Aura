# 01: Foundation documents: architecture, roadmap, dependency strategy, checklist

**What to build:** The written foundation every later phase works from. Someone reading these documents should understand how AURA is structured, why, what comes next, and how "verified" is defined, before any significant code exists. Source: `.scratch/foundation/spec.md`, `plan/handoff-1.md`, `instruction.md`.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] Technical architecture document covering: module boundaries (audio engine with no React/DOM dependency, sound design, personalisation, storage, UI), the engine facade's interface (start, stop, set mode, set layer level, set parameter, state snapshot, dispose), the master output stage (headroom → safety limiter), the layer contract, the injected audio context and seeded random source, and where IndexedDB and personalisation will plug in
- [x] Architecture document explains significant decisions and their trade-offs, and states browser limitations honestly (autoplay, background playback, AudioWorklet support, iOS Safari)
- [x] Performance budget written down (target CPU share, maximum active nodes, render-quantum headroom, mobile/battery considerations)
- [x] Roadmap mapping handoffs 2–8 to milestones, each with explicit exit criteria
- [x] Dependency strategy: each planned dependency justified, rejected alternatives listed; the native Web Audio / AudioWorklet / Tone.js decision rule recorded; local-only fonts and assets
- [x] Development checklist: typecheck, lint, tests, production build, and a critical listening pass for any audio change
- [x] Changelog and development-status document created
- [x] `GLOSSARY.md` started with Mode, Layer, Parameter, Soundscape, Preset, Session, Profile (plus Engine facade, Master bus)
- [x] ADRs in `docs/adr/`: engine/UI separation; injected audio context; Vitest browser mode (Chromium via Playwright) over a Node Web Audio polyfill; Tone.js policy
- [x] No claims of scientific or cognitive benefits anywhere

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Verified every item against the repo and ticked them:

- `docs/architecture.md`: module boundaries (§2), facade (§4), signal path and master output (§5), layer contract (§6), seeded randomness (§7), where later phases plug in (§9), browser limitations stated honestly (§10), performance budget (§11), trade-offs (§12).
- `docs/roadmap.md`: M2–M8 mapped to handoffs, each with explicit exit criteria.
- `docs/dependency-strategy.md`: every dependency justified, rejected alternatives listed, native Web Audio / AudioWorklet / Tone.js rule (ADR 0004), local-only fonts and assets.
- `docs/development-checklist.md`; `CHANGELOG.md`; `docs/development-status.md`.
- `GLOSSARY.md`: all required terms present.
- `docs/adr/0001`–`0004` present.
- Grep found no scientific or cognitive-benefit claims outside the rules that forbid them.

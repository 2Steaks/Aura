# 01: Foundation documents: architecture, roadmap, dependency strategy, checklist

**What to build:** The written foundation every later phase works from. Someone reading these documents should understand how AURA is structured, why, what comes next, and how "verified" is defined, before any significant code exists. Source: `.scratch/foundation/spec.md`, `plan/handoff-1.md`, `instruction.md`.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Technical architecture document covering: module boundaries (audio engine with no React/DOM dependency, sound design, personalisation, storage, UI), the engine facade's interface (start, stop, set mode, set layer level, set parameter, state snapshot, dispose), the master output stage (headroom → safety limiter), the layer contract, the injected audio context and seeded random source, and where IndexedDB and personalisation will plug in
- [ ] Architecture document explains significant decisions and their trade-offs, and states browser limitations honestly (autoplay, background playback, AudioWorklet support, iOS Safari)
- [ ] Performance budget written down (target CPU share, maximum active nodes, render-quantum headroom, mobile/battery considerations)
- [ ] Roadmap mapping handoffs 2–8 to milestones, each with explicit exit criteria
- [ ] Dependency strategy: each planned dependency justified, rejected alternatives listed; the native Web Audio / AudioWorklet / Tone.js decision rule recorded; local-only fonts and assets
- [ ] Development checklist: typecheck, lint, tests, production build, and a critical listening pass for any audio change
- [ ] Changelog and development-status document created
- [ ] `GLOSSARY.md` started with Mode, Layer, Parameter, Soundscape, Preset, Session, Profile (plus Engine facade, Master bus)
- [ ] ADRs in `docs/adr/`: engine/UI separation; injected audio context; Vitest browser mode (Chromium via Playwright) over a Node Web Audio polyfill; Tone.js policy
- [ ] No claims of scientific or cognitive benefits anywhere

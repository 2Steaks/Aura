# Spec: AURA Foundation (Handoff 1)

Status: ready-for-agent

Source: `plan/handoff-1.md`, governed by `instruction.md`.

## Problem Statement

I want AURA to become a personal generative ambient audio app good enough that I'd choose it over paying for Endel. Right now there's nothing to build on: no project, no architecture, no agreed way of checking whether the audio is actually good. If the whole app gets built in one go, I'll probably end up with a pretty interface sitting on top of thin, loop-sounding placeholder audio, and decisions that are hard to undo. I need a foundation where the audio engine is clearly the centre, the structure can take the later phases (engine, sound design, personalisation, UI, local-first/PWA, QA, refinement) without rework, and audio quality can be checked automatically from the start, not judged by eye from a UI that looks finished.

## Solution

A deliberately small but real foundation:

- A written technical architecture, roadmap, directory structure, dependency strategy and development checklist that every later phase works from.
- A scaffolded React + TypeScript + Vite project with type checking, tests and a production build all working from day one.
- A first version of the audio engine's public facade: the one interface the UI, personalisation and tests all talk to. Behind it sits a minimal but genuine signal path (context lifecycle → one simple layer → master gain with a safety limiter). It makes a real, quiet, smooth sound, not a placeholder beep.
- An offline-render test harness that drives the facade, renders audio faster than real time, and checks the samples: peak level, clicks, silence, runaway signal and smoothness. Every later phase reuses it.
- A bare app shell that can start and stop the engine after a user gesture, which shows the whole chain works end to end in a browser.

## User Stories

1. As the owner of AURA, I want a written technical architecture document, so that every later phase builds on one coherent design instead of guesswork.
2. As the owner, I want the architecture document to explain significant decisions and their trade-offs, so that I can challenge weak decisions before they're baked in.
3. As the owner, I want a roadmap that maps handoffs 2–8 to concrete milestones, so that I can see what comes next and what "done" means for each phase.
4. As the owner, I want a dependency strategy that justifies each dependency and lists rejected alternatives, so that the app stays lean and works offline.
5. As the owner, I want a clear rule for when to use native Web Audio, AudioWorklet or Tone.js, so that the engine favours control and quality over convenience.
6. As the owner, I want a development checklist that runs after every change (typecheck, tests, build, listening check), so that nothing is claimed to work without being verified.
7. As the owner, I want a changelog and a development-status document from day one, so that progress and known limitations are always recorded honestly.
8. As the owner, I want a directory structure that separates the audio engine, sound design, personalisation, storage and UI, so that each can change without breaking the others.
9. As the owner, I want the audio engine to have no dependency on React or the DOM, so that it can be tested offline and reused under any interface.
10. As a developer, I want a single engine facade (start, stop, set mode, set layer level, set parameter, dispose), so that the UI and personalisation never reach into internal audio nodes.
11. As a developer, I want the engine to accept an injected audio context, so that the same code runs live in the browser and offline in tests.
12. As a developer, I want the engine to accept an injected seeded random source, so that generative variation is reproducible in tests and still varied in real use.
13. As a developer, I want all parameter changes to go through smoothed ramps, so that no change ever produces a click or a sudden jump in level.
14. As a listener, I want a master output stage with headroom and a safety limiter, so that the sound can never clip or spike to a painful level.
15. As a listener, I want start and stop to fade in and out, so that playback never begins or ends abruptly.
16. As a listener, I want the first audible signal to be soft, warm and smooth, so that even the foundation sounds like AURA and not a test tone.
17. As a developer, I want a typed configuration model for layers and parameters with defined safe ranges, so that out-of-range values are clamped instead of producing harsh sound.
18. As a developer, I want a layer contract that every future layer (foundation, pads, drone, noise, texture, modulation) implements, so that adding layers in handoff 2 is consistent and doesn't need the facade to change.
19. As a developer, I want a mode identifier type covering Deep Focus, Creative, Relax and Sleep, so that later sound-design work plugs into a fixed vocabulary.
20. As a developer, I want an offline-render test harness that renders N seconds through the facade and returns the samples, so that audio behaviour can be asserted automatically.
21. As a developer, I want reusable audio assertions (peak ceiling, RMS within a range, no discontinuities above a threshold, no NaN or denormal runaway, no unintended silence), so that every phase checks audio quality the same way.
22. As a developer, I want a test proving start fades in smoothly and stop fades out to silence, so that the click-free guarantee is enforced.
23. As a developer, I want a test proving a sudden parameter change produces no discontinuity, so that smoothing can't regress.
24. As a developer, I want a test proving the limiter holds output under the ceiling even with every layer at maximum, so that clipping protection is verified, not assumed.
25. As a developer, I want a test proving dispose releases the engine cleanly, so that later lifecycle work starts from a leak-free base.
26. As a developer, I want a lightweight audio analysis helper (level over time, spectral balance summary), so that later phases can assert things like "no harsh high-frequency content" and "not too much bass".
27. As a developer, I want a way to render and save a short audio file from the harness, so that I can listen critically to exactly what the tests checked.
28. As a listener, I want a bare app shell with a single start/stop control, so that I can hear the engine running live in a real browser.
29. As a listener on iOS Safari, I want audio to unlock on my first tap, so that browser autoplay restrictions don't leave the app silent.
30. As a developer, I want strict TypeScript with no implicit any, so that type errors are caught before anything runs.
31. As a developer, I want lint and format checks, so that the codebase stays consistent across phases and agents.
32. As a developer, I want one command that runs typecheck, lint, tests and build, so that "verified" has a single unambiguous meaning.
33. As a developer, I want a documented command to run a single test file, so that I can iterate quickly on one area.
34. As the owner, I want fonts and assets planned as local-only from the start, so that the later PWA and offline work doesn't need reworking.
35. As the owner, I want the architecture to record where IndexedDB storage and personalisation will plug in, so that handoffs 4 and 6 attach to known seams.
36. As the owner, I want the architecture document to state known browser limitations (autoplay, background playback, AudioWorklet support), so that expectations stay honest.
37. As the owner, I want a performance budget written down (target CPU share, max active nodes, render-quantum headroom), so that sound richness is balanced against battery and mobile limits from the start.
38. As the owner, I want a glossary started with the core domain terms (Mode, Layer, Parameter, Soundscape, Preset, Session, Profile), so that code, specs and conversations use the same language.
39. As the owner, I want ADRs recorded for the foundational decisions (engine/UI separation, context injection, test-environment choice, Tone.js policy), so that future work can see why things are the way they are.
40. As the owner, I want CLAUDE.md updated with the real build, test and single-test commands once they exist, so that future agent sessions are productive immediately.

## Implementation Decisions

- **Documents produced**: technical architecture, roadmap (handoffs 2–8 as milestones with exit criteria), dependency strategy, development checklist, changelog, development status. Start `GLOSSARY.md` and `docs/adr/` with the foundational ADRs listed in story 39.
- **Stack**: React + TypeScript (strict) + Vite. The engine uses native Web Audio nodes by default. AudioWorklet is reserved for DSP that native nodes can't do well, such as custom noise colouring, smoothing-sensitive generators and metering. Tone.js isn't used in the foundation; it's only allowed later, case by case, where the dependency strategy records a clear benefit it brings over native nodes.
- **Module boundaries**:
  - *Audio engine* (no React/DOM imports): facade, context lifecycle, master bus, layer contract, parameter smoothing, random source.
  - *Sound design* (later, handoff 3): mode definitions and presets, consumed by the engine through the facade's mode setter.
  - *Personalisation* (later, handoff 4) and *storage* (later, handoff 6): influence the engine only through the facade.
  - *UI*: React. Talks to the engine only through the facade, via a thin adapter that exposes engine state to components.
- **Engine facade (deep module, small interface)**: created with an injected base audio context and an optional seeded random source. It exposes start (fades in), stop (fades out), set mode, set layer level, set parameter, a read-only state snapshot, and dispose. Every setter goes through smoothed ramps with clamped, documented safe ranges. The interface should stay stable as layers are added in handoff 2.
- **Layer contract**: every layer connects to the master bus, exposes a typed parameter set with ranges and defaults, supports smoothed level changes, and can be started, stopped and disposed. The foundation ships one minimal genuine layer, a soft, slowly drifting harmonic tone with gentle filtering, to prove the contract and the harness. It is not intended as final sound design.
- **Master bus**: master gain with deliberate headroom → safety limiter (a fast compressor configured as a brick-wall-style limiter) → destination, with output level available for metering. The limiter is the last line of defence; gain staging should keep it mostly inactive.
- **Randomness**: a seeded PRNG injected into the engine. All generative choices draw from it, so offline renders are deterministic for a given seed.
- **Test environment**: engine tests run in a real browser through Vitest browser mode (Chromium via Playwright), using the browser's own offline audio context. That gives true-to-spec Web Audio and AudioWorklet behaviour. A Node Web Audio polyfill was considered and rejected for the main suite, because its behaviour can drift from browsers. Record this in an ADR.
- **App shell**: one screen with a start/stop control that creates or resumes the live audio context on a user gesture. No design system, mode UI or visualisation yet.
- **Verification command**: one script that runs typecheck, lint, tests and production build. CLAUDE.md gets the build, test and single-test commands.

## Testing Decisions

- **One seam**: the engine facade. Tests create the engine with an offline audio context and a fixed seed, call facade methods on a schedule (including at offline render times), render, and assert on the output samples. Tests never inspect internal nodes or private state. If the facade and the audio output are correct, the test passes, however the insides are arranged.
- **What a good test looks like**: it describes audible behaviour ("stopping fades to silence within the release time", "no sample-to-sample jump above threshold when intensity jumps 0→1", "peak never exceeds the ceiling with every layer at max"). It's deterministic, because the seed is fixed, and it runs at least several seconds of render, so slow evolution is exercised.
- **Shared audio-assertion library**: peak ceiling, RMS window bounds, discontinuity detection, NaN/Inf/denormal checks, silence detection and a coarse spectral-balance summary. It's built in this phase and reused by every later phase.
- **Modules tested now**: engine facade (lifecycle, smoothing, clamping, limiter, dispose) and the assertion library itself (against synthetic signals with known defects, so it's proven to catch clicks and clipping).
- **Not tested at this seam now**: the React shell. It's checked by manual listening in the browser, and the UI and storage seams come in their own phases.
- **Prior art**: none. This is a greenfield repo, and these tests become the prior art for later phases.
- **Listening check**: the harness can write a rendered WAV for critical listening. The development checklist requires a listening pass alongside automated tests for any audio change.

## Out of Scope

- The full layer set (pads, drone/sub-bass, noise, environmental texture, modulation system, reverb/delay): handoff 2.
- Distinct mode sound design, presets and sleep timer: handoff 3.
- Personalisation, feedback and session history: handoff 4.
- Visual design, visualisation, mode selector and advanced controls: handoff 5.
- IndexedDB, PWA, service worker, offline caching, export/import, and the full audio-lifecycle handling (interruptions, device changes, backgrounding): handoff 6. Only gesture-unlock is in scope here.
- Cross-browser QA matrix and accessibility audit: handoff 7.

## Further Notes

- `instruction.md` takes priority: quality of the listening experience over speed. Even the foundation's single layer should sound smooth and pleasant; a raw oscillator tone doesn't meet the bar.
- Never claim scientific or cognitive benefits anywhere in docs or UI.
- The repo isn't a git repository yet. Consider `git init` before implementation so changes are tracked from the first commit.

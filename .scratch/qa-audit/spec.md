# Spec: AURA Integration and QA Audit (Handoff 7)

Status: ready-for-agent

Source: `plan/handoff-7.md`, governed by `instruction.md`. Builds on the foundation spec (`.scratch/foundation/spec.md`) and assumes handoffs 2–6 have been implemented.

## Problem Statement

By the time handoffs 2–6 are done, AURA will have an audio engine, four modes, personalisation, a full UI, local storage and a PWA. I have no reliable way to know whether it all works *together*, and whether it really sounds good across hours of listening on the devices I actually use. Every phase was tested on its own, but the integration points haven't been tested as a whole: mode switches while personalisation nudges parameters, the sleep timer fading out while the screen is locked, preferences surviving a reload offline. Those are where things fail quietly. A screen can look finished while the audio behind it clips on a mode switch, booms on phone speakers, collapses in mono or leaks memory after an hour. I don't want features marked done because their UI exists. I want evidence that each one works, an honest list of what doesn't, and a performance and accessibility baseline I can trust before final refinement (handoff 8).

## Solution

A systematic, mostly automated audit of the whole application, built from two test seams plus a short manual device checklist:

- **Audio QA at the engine facade.** Long offline renders of every mode, every transition and every extreme parameter combination, checked against the shared audio-assertion library: peak and true-peak ceilings, discontinuities, spectral peaks and resonances, low-end and high-end energy limits, noise quality, mono compatibility and stereo correlation, plus memory and processing-cost growth over long renders.
- **Functional, persistence, offline and accessibility QA against the built production app**, driven by Playwright in Chromium, WebKit and Firefox: play/pause, modes, sliders, session timer, sleep timer, preferences, history, feedback→personalisation, PWA offline operation, keyboard use, labels, contrast and reduced motion.
- **A manual device checklist** for what automation can't reach honestly: iOS Safari and Android Chrome on real hardware (autoplay unlock, interruption and resume, backgrounding, lock screen, route changes, battery feel), plus critical listening on headphones, laptop speakers and a phone speaker.
- **Fixes and optimisation** for every defect found, each one covered by a regression test at the appropriate seam.
- **An honest record**: an audit report, a feature verification matrix (each feature: how it was verified, result, evidence), a known-limitations document, and updates to the changelog and development status.

## User Stories

### Functional verification
1. As the owner, I want a feature verification matrix listing every user-facing feature with its verification method, result and evidence, so that nothing is marked complete just because its UI exists.
2. As a listener, I want each of the four modes (Deep Focus, Creative, Relax, Sleep) to start and produce its own distinct sound, so that mode choice actually matters.
3. As the owner, I want an automated check that the four modes differ measurably in spectral balance, movement and density, so that modes can't silently collapse into the same sound.
4. As a listener, I want each sound layer to be audibly controllable on its own, so that muting or boosting one layer doesn't affect the others.
5. As the owner, I want a test proving each layer can be soloed and muted independently without changing other layers' output, so that layer independence is verified.
6. As a listener, I want every slider (intensity, texture, movement, master volume and the advanced controls) to change the sound in the expected direction, so that controls feel meaningful.
7. As the owner, I want end-to-end tests that move each slider in the real app and confirm the engine parameter changes, so that the UI-to-engine wiring is proven.
8. As a listener, I want play and pause to always respond, fade smoothly and never leave the app in a stuck state, so that I trust the main control.
9. As the owner, I want a test that rapidly toggles play/pause many times, so that race conditions in start/stop are caught.
10. As a listener, I want the session timer to be accurate over long sessions, so that it reflects how long I've actually listened.
11. As the owner, I want a test confirming the session timer stays within one second of real elapsed time over a long simulated session, including across pause/resume, so that drift is caught.
12. As a Sleep listener, I want the sleep timer to fade out gently and stop at the time I chose, so that I can fall asleep without an abrupt cut-off.
13. As the owner, I want a test proving the sleep timer's fade-out starts and ends at the configured times and reaches true silence, so that the Sleep feature is verified.
14. As a listener, I want mode switches to crossfade smoothly with no gap, jump or click, so that changing environments feels seamless.
15. As a listener, I want my preferences to still be there after I reload or reopen the app, so that I don't have to set things up again.
16. As the owner, I want tests that change preferences, reload the app and confirm they're restored from storage, so that persistence is proven.
17. As a listener, I want my session history to record each session's mode and duration correctly, so that the history is trustworthy.
18. As the owner, I want a test that completes sessions and checks the recorded history entries, so that history works end to end.
19. As a listener, I want my ratings to actually shift how future soundscapes are generated, so that feedback feels worthwhile.
20. As the owner, I want a test that submits a consistent pattern of feedback and confirms the profile weights and the generated parameters move in the expected direction, so that the feedback→personalisation loop is verified.
21. As a listener, I want export, import and reset of my data to work, so that I stay in control of it.
22. As the owner, I want a test confirming export→reset→import restores an equivalent profile, so that data portability is proven.
23. As a listener, I want the app to work fully offline after first load, so that I can use it anywhere.
24. As the owner, I want a test that loads the built app, goes offline, reloads and plays audio, so that offline operation is verified rather than assumed.
25. As the owner, I want a test confirming no network requests are made during normal use after install, so that "local-first" is proven.

### Audio quality
26. As a listener, I want the output never to clip, so that the sound is never distorted.
27. As the owner, I want every mode rendered for an extended duration at default and at every extreme parameter combination, asserting peak and inter-sample peak stay under the ceiling, so that clipping protection is verified across the parameter space.
28. As the owner, I want to know how often the safety limiter actually engages, so that gain staging, not the limiter, does the work.
29. As a listener, I want no abrupt transitions anywhere: start, stop, pause, mode switch, preset change, slider jump, sleep fade, personalisation updates, so that nothing jolts me.
30. As the owner, I want discontinuity and short-term loudness-jump assertions run across every transition type, so that abrupt changes are caught automatically.
31. As a listener, I want no piercing or whistling resonances, so that long listening stays comfortable.
32. As the owner, I want a spectral peak detector that flags narrow, persistent peaks above a threshold relative to the surrounding spectrum, so that unpleasant resonances are caught.
33. As a listener, I want bass that feels deep without booming or distorting small speakers, so that it works on headphones and phones alike.
34. As the owner, I want per-mode limits on sub-bass and low-frequency energy relative to the overall level, plus a check for content below the useful audible range, so that excessive or wasted bass is caught.
35. As a listener, I want no harsh high-frequency content, so that the sound stays soft.
36. As the owner, I want per-mode limits on high-frequency energy, so that harshness regressions are caught.
37. As a listener, I want noise textures that sound organic, not hissy, digital or stepped, so that they blend naturally.
38. As the owner, I want noise-quality checks (spectral slope matches the intended colour, no periodicity or audible repetition within long renders), so that noise generators are verified.
39. As a listener on a mono speaker, I want the sound to stay full when summed to mono, so that it works on phone speakers and smart speakers.
40. As the owner, I want mono-fold-down and stereo-correlation checks for every mode, so that phase cancellation is caught.
41. As a listener, I want the soundscape never to loop audibly, so that it stays immersive over hours.
42. As the owner, I want a repetition check on long renders (self-similarity across time windows), so that audible loops are caught.
43. As the owner, I want rendered WAVs of every mode and every transition saved for critical listening, so that what the tests checked can also be judged by ear.
44. As the owner, I want a written critical-listening log covering headphones, laptop speakers and a phone speaker, so that subjective quality is recorded, not assumed.

### AudioContext lifecycle
45. As a listener, I want audio to start on my first tap on every browser, so that autoplay restrictions never leave me in silence.
46. As a listener, I want audio to recover after a phone call, a notification, Siri or switching apps, so that interruptions don't break my session.
47. As a listener, I want plugging in or unplugging headphones or Bluetooth not to break or blast the audio, so that device changes are safe.
48. As a listener, I want the UI always to reflect the real playback state (playing, suspended, interrupted), so that it never claims to be playing when it isn't.
49. As the owner, I want automated tests that force context suspension and resume and check the UI and engine state stay consistent, so that lifecycle handling is verified where browsers allow it.
50. As the owner, I want a manual device checklist for iOS Safari and Android Chrome covering unlock, interruption, backgrounding, lock screen and route changes, so that mobile-only behaviour is verified on real hardware.

### Browser coverage
51. As a listener on desktop Chrome, Safari or Firefox, I want the full experience to work, so that I can use any desktop browser.
52. As the owner, I want the end-to-end suite run against Chromium, WebKit and Firefox, so that cross-engine regressions are caught automatically.
53. As a listener on iOS Safari, I want the app to install to my home screen and play reliably, so that it's a real daily-use app on my iPhone.
54. As a listener on Android Chrome, I want the app to install and play reliably, so that it works on Android too.
55. As the owner, I want a browser support matrix recording what was tested, on which versions and devices, and with what result, so that support claims are evidence-based.
56. As the owner, I want any browser-specific degradations (missing AudioWorklet features, background suspension, install limitations) documented, so that expectations stay honest.

### Accessibility
57. As a keyboard user, I want to reach and operate every control (play/pause, modes, sliders, timers, screens, data controls) with the keyboard alone, so that I don't need a mouse.
58. As a keyboard user, I want a clearly visible focus indicator that suits the dark theme, so that I always know where I am.
59. As a screen-reader user, I want every control to have a clear name, role and current value, so that I understand what each one does.
60. As a screen-reader user, I want playback state and mode changes announced, so that I know what's happening without looking.
61. As a low-vision user, I want text and controls to meet WCAG AA contrast against the dark palette, so that the atmospheric design stays readable.
62. As a user sensitive to motion, I want the visualisation to calm down or become static when reduced motion is requested, so that the app is comfortable to use.
63. As a user, I want touch targets big enough on iPhone-sized screens, so that controls are easy to hit.
64. As the owner, I want automated accessibility scans of every screen plus keyboard-navigation tests, so that accessibility regressions are caught.
65. As the owner, I want a manual screen-reader pass with VoiceOver on iOS and macOS, so that real assistive-technology behaviour is verified.

### Performance
66. As a listener, I want AURA to run for hours without stuttering, so that long focus and sleep sessions aren't interrupted.
67. As the owner, I want audio processing cost measured per mode against the performance budget from the architecture document, so that CPU use is known and bounded.
68. As the owner, I want render-quantum headroom measured during live playback in the browser, so that dropout risk is quantified.
69. As a listener on a phone, I want AURA not to drain my battery unnecessarily, so that I can use it all night.
70. As the owner, I want the visualisation to throttle or pause when the app is hidden, when reduced motion is on, or when only audio is needed, so that rendering doesn't waste battery.
71. As the owner, I want a long-session memory test (node count, heap and listeners stable across many mode switches and play/pause cycles), so that memory leaks are caught.
72. As the owner, I want frame-time measurement of the visualisation on a throttled CPU profile, so that rendering stays smooth on modest hardware.
73. As a listener, I want the app to load quickly, so that I can start listening straight away.
74. As the owner, I want bundle size, first-load and time-to-first-sound measured against stated budgets, so that loading regressions are caught.
75. As the owner, I want each optimisation recorded with before/after numbers, so that its value is proven and it didn't degrade sound quality.

### Final requirement and reporting
76. As the owner, I want the single verification command (typecheck, lint, tests, production build) to pass cleanly at the end of the audit, so that the codebase is in a known-good state.
77. As the owner, I want every known limitation documented in one place, so that I know exactly what AURA can and can't do.
78. As the owner, I want every defect found logged as an issue with severity, fixed or explicitly deferred, so that nothing is lost.
79. As the owner, I want every fix to come with a regression test at the appropriate seam, so that defects stay fixed.
80. As the owner, I want the changelog and development-status documents updated with the audit outcome, so that handoff 8 starts from an accurate picture.
81. As the owner, I want no scientific or cognitive-benefit claims anywhere in the app or docs, verified by a content sweep, so that AURA stays honest.

## Implementation Decisions

- **Two test seams, no more.**
  - *Seam A: engine facade + offline render harness* (from the foundation). All audio-quality, transition, lifecycle-state-machine and long-render resource checks happen here: deterministic (fixed seed), faster than real time, and running in a real browser via Vitest browser mode.
  - *Seam B: the built production app*, driven by Playwright against a production preview build. All functional, persistence, offline/PWA, accessibility, reduced-motion, cross-engine and loading-performance checks happen here.
  - Personalisation and storage are exercised through Seam B (UI actions → observable outcomes), not tested directly in this phase. Their own unit-level tests belong to handoffs 4 and 6.
- **Audio-assertion library extensions** (shared, reused by handoff 8):
  - inter-sample/true-peak estimation via oversampling
  - short-term loudness and loudness-jump detection across transitions
  - narrow-band spectral peak/resonance detector
  - band-energy ratios (sub-bass, low, mid, high) with per-mode limits
  - spectral slope check for noise colour
  - mono-fold-down level loss and inter-channel correlation
  - long-window self-similarity for loop detection
  - limiter engagement ratio
- **Per-mode audio profiles.** Each mode gets a declared acceptance profile (loudness target range, band-energy limits, max high-frequency ratio, minimum mono correlation, movement range). Seam A tests assert each mode's renders fall within its profile. The profiles live alongside the mode definitions from handoff 3, so sound design and QA share one source of truth.
- **Parameter-space sweep.** Seam A renders defaults, every extreme corner of the user-facing parameters, and a seeded random sample of combinations, so the space is covered without an exhaustive explosion.
- **Transition matrix.** Every ordered pair of modes, plus start/stop/pause/resume, sleep fade, slider jumps and personalisation-driven parameter updates, is rendered and checked for discontinuities and loudness jumps.
- **Long renders.** At least one render per mode long enough to cover the slowest designed variation cycle, so non-repetition and stability are exercised. A shorter, quicker set runs in the default suite, and the long set runs in a separate, explicitly invoked audit command.
- **Engine observability for tests.** The facade's read-only state snapshot is extended (if not already) to expose limiter gain reduction, active node/voice count and current effective parameter values. This is how Seam B confirms slider→engine wiring and how leak tests count nodes, without reaching into internals. The snapshot is exposed in the app through the existing UI adapter, plus a test-only hook enabled only in test builds.
- **Time control in Seam B.** Session timer, sleep timer and long-session tests use Playwright's clock control instead of real waiting, cross-checked by one shorter real-time test.
- **Offline verification.** Seam B runs against the production build with the service worker active, toggles the browser context offline, reloads and asserts the app shell loads and audio starts. A network-request guard fails the test on any outbound request after install.
- **Accessibility tooling.** An automated accessibility scanner (axe-core via its Playwright integration) runs on every screen and in key states, with WCAG 2.2 AA as the target. Keyboard-only navigation tests cover every control. Reduced motion is tested by emulating the media feature and asserting the visualisation's motion parameters drop to the reduced profile. A manual VoiceOver pass is recorded.
- **Performance measurement.** Audio cost is measured in-browser per mode (render-quantum timing / processing load where the browser exposes it, otherwise wall-clock offline render ratio as a proxy). Visualisation frame time is measured under CPU throttling. Bundle size, first load and time-to-first-sound are measured on the production build. Results are compared with the architecture document's performance budget, and budgets are set there if any are missing.
- **Battery behaviour.** The visualisation pauses when the document is hidden and reduces its frame rate when reduced motion is on or the app is in a low-power state. The audio graph is pruned of silent, inactive layers.
- **Manual device checklist.** A written, repeatable checklist for iOS Safari (installed PWA and in-browser) and Android Chrome covering gesture unlock, interruption and resume, backgrounding, lock screen, Bluetooth/headphone route changes, sleep timer with the screen locked, and battery over a one-hour session. Results go in the browser support matrix.
- **Deliverables produced**: audit report, feature verification matrix, browser support matrix, critical-listening log, known-limitations document, performance baseline (before/after for each optimisation), updated changelog and development status, and an audit command documented in CLAUDE.md.
- **Defect handling.** Each defect becomes an issue file under this spec's `issues/` directory with a severity (critical/major/minor), a fix, or an explicit deferral that goes into known limitations.

## Testing Decisions

- **What a good test looks like**: it asserts on behaviour the user can perceive or observe (rendered samples, visible UI state, stored data surviving reload, network silence offline), never on internal node structure or private state. It's deterministic: fixed seeds at Seam A, controlled clocks at Seam B. Audio tests describe the audible property ("Sleep→Relax crossfade has no loudness jump over 1 dB in 400 ms", "Deep Focus sub-bass ratio stays under its profile limit at max intensity").
- **Seam A (engine facade) covers**: clipping and true peak, limiter engagement, transitions, resonances, bass and treble balance, noise quality, mono/stereo compatibility, repetition, mode distinctness, layer independence, lifecycle state machine (suspend/resume/dispose), and long-render node/memory stability.
- **Seam B (built app) covers**: every functional item in the feature matrix, persistence across reload, session history, feedback→personalisation outcomes, export/reset/import round-trip, offline/PWA, no network after install, accessibility scans, keyboard navigation, reduced motion, cross-engine runs (Chromium, WebKit, Firefox), loading and frame-time metrics.
- **Manual only (documented, not automated)**: real-device iOS Safari and Android Chrome behaviour, VoiceOver, critical listening on multiple playback devices, battery observation. Automation would give false confidence here; WebKit desktop isn't iOS Safari.
- **Prior art**: the foundation's offline-render harness and audio-assertion library (Seam A), and whatever Seam B tests handoffs 5 and 6 introduce. This phase extends them and doesn't build parallel infrastructure.
- **Suite split**: a fast default suite (part of the single verification command) and a slower audit suite (long renders, full parameter sweep, full transition matrix, all three engines) behind its own command.

## Out of Scope

- New features, new modes or new layers. The audit verifies and fixes; it doesn't expand scope.
- Subjective sound redesign (refining harmonic choices, textures, overall character): handoff 8. This phase only fixes objective defects (clipping, clicks, resonances, imbalance, leaks) and records subjective notes in the listening log for handoff 8.
- CI pipeline setup and hosted device farms. Tests run locally, and real-device checks are manual.
- Guaranteeing background playback where browsers prevent it: documented as a limitation instead.
- Any claim of scientific, cognitive or health effects.

## Further Notes

- This spec was written before handoffs 2–6 were implemented. When work starts, reconcile its module names and facade members with what actually exists, and prefer existing seams and helpers over the ones described here.
- `instruction.md` takes priority: an audit that passes every automated check but sounds fatiguing after an hour hasn't passed. The critical-listening log is a first-class deliverable, not an afterthought.
- Desktop WebKit in Playwright approximates Safari but isn't iOS Safari. iOS-specific behaviour (audio session, silent switch, backgrounding, PWA install) must be verified on a real device and recorded.
- The repo isn't yet a git repository. The audit's before/after performance comparisons and regression tracking depend on version history, so it should be by then.

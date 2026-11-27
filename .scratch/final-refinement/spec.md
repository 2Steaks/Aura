# Spec: AURA Final Product Refinement (Handoff 8)

Status: ready-for-agent

Source: `plan/handoff-8.md`, governed by `instruction.md`. Builds on the outputs of handoffs 1–7 (see `.scratch/foundation/spec.md` for the engine facade and audio-assertion harness this spec reuses).

## Problem Statement

By this stage AURA works: the four modes play, layers and controls respond, personalisation learns, data stays local, and the app installs and runs offline. But "works" isn't the bar. I want an app I'd choose over paying for Endel, and the gap between a functioning ambient player and a personal audio instrument is in the details. Some modes may still sound repetitive or synthetic over a long session. Some harmonic combinations or frequency regions may tire the ear. The modes may not be level-matched, so switching makes the volume jump. Transitions may dip or bump. Startup, mode switching and session controls may feel like a web form, not a calm instrument. On top of that, nothing yet proves the production build, PWA install, offline behaviour, local-only data and cross-browser audio actually hold up together, and the documentation a returning user or a future developer would need doesn't exist.

## Solution

A refinement pass that changes how AURA *feels* and proves it, without adding features for their own sake:

- **Sound**: each of the four modes is critically auditioned over long renders and refined: harmonic vocabulary, frequency balance, texture, spatial movement, transitions, variation and loudness. Anything repetitive, artificial or distracting is removed or reworked. A new long-render listening audit at the engine facade turns those judgements into regression checks: no audible looping, consistent perceived loudness across modes, no harsh or boomy regions, good mono compatibility, smooth transitions.
- **Experience**: startup, mode switching, play/pause, session controls, soundscape exploration, personalisation and mobile use are refined so the app behaves as one coherent instrument. Every control fades, nothing jumps, and the first ten seconds feel deliberate.
- **Product readiness**: a Playwright end-to-end suite against the production build verifies startup, mode switching, play/pause, PWA installability, offline reload and that personal data never leaves the device. A documented manual QA matrix covers what automation can't reach (real iOS Safari, Android Chrome, desktop Safari and Firefox audio, backgrounding and device changes).
- **Deliverables**: installation instructions, architecture documentation, audio engine documentation, user guide, known limitations and a future roadmap, all accurate to the shipped code.

## User Stories

### Sound quality

1. As a listener, I want each mode to keep evolving across a multi-hour session without any audible loop, so that I stop noticing the sound and can settle into it.
2. As a listener, I want each mode's harmonic combinations to stay consonant and unresolved-but-calm, so that no chord change pulls my attention.
3. As a listener, I want Deep Focus to sit in a steady, low-distraction frequency profile without melodic events that grab attention, so that it fades into the background of work.
4. As a listener, I want Creative to have more movement and harmonic colour than Deep Focus while staying non-intrusive, so that it feels lighter and more open.
5. As a listener, I want Relax to feel warm, slow and spacious, so that it reads as unwinding, not as background for work.
6. As a listener, I want Sleep to be darker, softer and slower-moving than every other mode, with no transient events, so that nothing startles me as I drift off.
7. As a listener, I want no harsh content in the 2–6 kHz presence region, so that long sessions don't cause ear fatigue.
8. As a listener, I want sub-bass that's felt rather than boomy, and that doesn't swamp small speakers, so that the sound works on headphones, laptops and phones.
9. As a listener, I want noise layers that sound organic (shaped, gently modulated) instead of static hiss, so that texture adds life, not irritation.
10. As a listener, I want environmental textures to appear and recede at natural, irregular intervals, so that they never sound triggered on a timer.
11. As a listener, I want spatial movement that's slow and wide but never disorienting, so that the stereo field feels alive without pulling my head side to side.
12. As a listener on a single speaker or mono Bluetooth device, I want the soundscape to keep its balance when summed to mono, so that layers don't vanish or comb-filter.
13. As a listener, I want all four modes level-matched to a common perceived loudness (Sleep deliberately a little quieter), so that switching modes never makes me reach for the volume.
14. As a listener, I want mode switches to crossfade without any dip, bump or click, so that changing mood feels like the room changing, not a track skip.
15. As a listener, I want intensity, texture and movement changes to glide audibly but smoothly, so that adjusting the sound feels like turning a physical dial.
16. As a listener, I want play to bloom in and pause to settle out, so that starting and stopping never jolt me.
17. As a listener, I want the Sleep fade-out and sleep timer to end with a long, imperceptible fade to silence, so that the moment the sound stops never wakes me.
18. As a listener, I want variation to stay inside each mode's designed character, so that "evolving" never means "suddenly sounds like a different mode".
19. As the owner, I want any layer, texture or modulation that sounds artificial or distracting removed instead of kept for feature count, so that four modes are exceptional.
20. As the owner, I want rendered WAV excerpts from each mode at several seeds and session lengths, so that I can do the critical listening myself and compare before and after.

### Startup and core controls

21. As a user, I want the app to open to a calm, ready screen with the last-used mode preselected, so that starting a session takes one tap.
22. As a user, I want the first tap to unlock audio and begin a gentle fade-in without visible lag, so that the start feels instantaneous and deliberate.
23. As a user on iOS Safari, I want audio to start reliably on my first tap, even after the app was installed to the home screen, so that I never face a silent screen.
24. As a user, I want a single, obvious play/pause control with a state I can always read, so that I never wonder whether sound is meant to be playing.
25. As a user, I want switching modes while playing to crossfade in place, so that I can explore without stopping the session.
26. As a user, I want switching modes while paused to just select the mode, so that pressing play starts where I expect.
27. As a user, I want the session timer to stay accurate across pause, resume and backgrounding, so that my session history is trustworthy.
28. As a user, I want to set a session or sleep timer in a couple of taps, so that I can start a timed session without menus.
29. As a user, I want master volume, intensity, texture and movement controls that respond immediately visually and smoothly audibly, so that the interface feels connected to the sound.

### Exploration and personalisation

30. As a user, I want the soundscape explorer to let me preview a variation briefly before committing, so that exploring doesn't interrupt my session harshly.
31. As a user, I want to save a soundscape I like as a favourite in one action, so that I can return to it later.
32. As a user, I want to rate a session quickly and optionally at the end, so that feedback never feels like a chore.
33. As a user, I want to see in plain language how my preferences are nudging the sound, so that personalisation feels explainable, not mysterious.
34. As a user, I want personalisation to change the sound gradually and within each mode's character, so that my feedback never produces a jarring change.
35. As a user, I want to inspect, export, import and reset my personal data from one clear screen, so that I stay in control of it.
36. As a user, I want the app to say plainly that my data lives only on this device and won't sync, so that I'm not misled.

### Mobile and accessibility

37. As an iPhone user, I want every primary control reachable with my thumb and sized for touch, so that I can use AURA one-handed in the dark.
38. As a mobile user, I want the visualisation to stay smooth without draining my battery, and to calm down when sound is quiet or paused, so that it supports the mood.
39. As a user who prefers reduced motion, I want the visualisation to respect that setting, so that the app stays comfortable.
40. As a keyboard user, I want every control reachable and operable with clear focus, so that I can use AURA without a mouse.
41. As a screen-reader user, I want controls labelled with their purpose and current value, so that I can operate the audio confidently.
42. As a mobile user, I want honest feedback when the browser pauses audio in the background, and a smooth resume when I return, so that I understand what happened.
43. As a user switching headphones or speakers, I want playback to continue or recover gracefully, so that a device change doesn't break the session.

### Product readiness

44. As the owner, I want the production build to succeed with no type, lint or test failures, so that "done" means verified.
45. As the owner, I want automated proof that the app installs as a PWA (valid manifest, icons, registered service worker), so that installability doesn't silently regress.
46. As the owner, I want automated proof that the installed app reloads and plays offline, so that offline support is tested, not just claimed.
47. As the owner, I want automated proof that no request leaves the app's own origin during a full session, so that "personal data remains local" is verified.
48. As the owner, I want a manual QA matrix for iOS Safari, Android Chrome, desktop Chrome, desktop Safari and Firefox, recorded with date, device and outcome, so that cross-browser audio claims are backed by evidence.
49. As the owner, I want no critical errors in the console during startup, mode switching, timers or offline use, so that the app is stable for daily use.
50. As the owner, I want CPU and memory checked over a long session on a mid-range phone and a laptop, so that the app doesn't leak or overheat over hours of use.

### Documentation deliverables

51. As a new user, I want installation instructions covering running locally, building and installing the PWA on iOS, Android and desktop, so that I can get AURA running.
52. As a future developer, I want architecture documentation that matches the shipped code, so that I can change it safely.
53. As a future developer, I want audio engine documentation explaining the signal path, layer contract, modulation, gain staging, loudness targets and each mode's design, so that I can extend the sound without degrading it.
54. As a user, I want a short user guide explaining the modes, controls, personalisation, timers and data controls, with no scientific claims, so that I can get the most from the app.
55. As a user and owner, I want a known-limitations document covering browser background playback, iOS quirks, storage eviction and no sync, so that expectations are honest.
56. As the owner, I want a future-development roadmap prioritised by listening-experience value, so that the next work raises quality instead of adding features.
57. As the owner, I want the changelog and development-status documents updated to reflect the final state, so that the project record stays honest.

## Implementation Decisions

- **No new product features.** Handoff 8 refines and verifies what exists. Anything that doesn't raise listening quality, coherence or readiness goes in the roadmap, not the build. Removing a weak layer or texture is a valid outcome.
- **Engine facade stays stable.** Sound refinement happens inside mode definitions, layers, modulation and the master stage. If a refinement truly needs a facade change, it must be additive and recorded in an ADR.
- **Loudness model.** Add a perceived-loudness measure to the audio analysis helper: K-weighted, gated integrated loudness over a long render, LUFS-style. Each mode's master gain is calibrated to a common target, with Sleep set a few LU below the others. Keep peak headroom so the safety limiter stays mostly idle in normal use. Record the targets and tolerance in the audio engine documentation. They are design constants, not per-user values.
- **Frequency-balance targets.** Define per-mode spectral envelopes (band energy ratios for sub, low, low-mid, presence and air) as design ranges in the sound-design module. Presence-band energy has an explicit ceiling in every mode. Sub energy has a ceiling relative to the low-mid band so playback on small speakers stays balanced.
- **Anti-repetition.** Variation sources (chord choice, texture scheduling, modulation rates) use incommensurate periods and seeded irregular timing, so no combined cycle recurs within a session-length window. Texture events use randomised inter-onset intervals with minimum spacing, not fixed timers.
- **Stereo and mono.** Spatial movement is limited to depths and rates that keep inter-channel correlation above a mono-safe floor. Very low frequencies stay centred.
- **Transitions.** Mode switches use an equal-power crossfade, long enough to feel like a morph. Every user-facing parameter change goes through the existing smoothing. Start, pause and sleep-timer end use designed fade curves, with the sleep fade much longer.
- **Startup.** The last-used mode and settings load from storage before the play control becomes active. The live audio context is created or resumed inside the first gesture handler, and fade-in starts in the same tick.
- **Session timing.** The session timer derives elapsed time from audio-context time and wall-clock checkpoints, not interval counting, so it stays correct across pause, background throttling and resume.
- **Personalisation influence** is applied as slow parameter targets within each mode's designed ranges, never as instant jumps. The explanation surface shows the top weighted preferences in plain language.
- **Visualisation cost.** The visualisation lowers frame rate and complexity when paused, when the tab is hidden, and under reduced motion. It reads audio-engine parameters, not per-frame FFT, wherever possible.
- **Privacy verification** is enforced by an E2E check that fails on any request outside the app's own origin, not by inspection alone.
- **Documentation set** lives under `docs/`: installation, architecture, audio engine, user guide, known limitations, roadmap. Update `CHANGELOG` and the development-status document. Update `GLOSSARY.md` if refinement introduces or sharpens terms, such as loudness target, crossfade, spectral envelope or variation window.
- **CLAUDE.md** gets the E2E test command and the command to render audition WAVs.

## Testing Decisions

Two seams, confirmed with the owner:

1. **Engine facade, offline render (existing seam).** Tests create the engine with an offline audio context and a fixed seed, drive it only through the facade, render, and assert on samples using the shared audio-assertion library. A new **listening audit** suite runs per mode:
   - **No audible looping**: over a long render, minutes-long and long enough to span several variation cycles, the autocorrelation of the short-term loudness and spectral-centroid envelopes shows no strong peak at any lag beyond a minimum. Run it at several seeds.
   - **Loudness consistency**: integrated loudness of each mode is within tolerance of the common target. Sleep is within tolerance of its lower target.
   - **Frequency balance**: band energy ratios fall inside each mode's designed envelope, presence never exceeds its ceiling, and sub never exceeds its ceiling relative to low-mid.
   - **Mono compatibility**: the mono sum loses no more than a small bounded amount of level, and inter-channel correlation stays above the floor.
   - **Transitions**: every mode-to-mode switch produces no discontinuity and no short-term loudness dip or bump beyond tolerance across the crossfade. The same holds for intensity, texture and movement jumps from min to max.
   - **Fades**: start blooms in, pause settles out, and the sleep timer ends in silence with no discontinuity and a monotonic loudness decline.
   - **Personalisation bounds**: applying an extreme preference profile keeps every mode inside its frequency and loudness envelope.
   - **Long-session safety**: no NaN, Inf, denormal runaway or level creep over the longest render.
   - The harness writes audition WAVs per mode and seed on demand, for critical listening. Automated checks don't replace listening. The development checklist still requires a listening pass for every sound change.
2. **Production app, Playwright E2E (new seam).** Tests run against the production preview build in Chromium, plus WebKit where the feature works there:
   - Startup reaches a ready state, and the first user gesture starts audio. The audio context reaches the running state, and a facade state snapshot exposed to the page reports playing.
   - Mode switching while playing and while paused behaves as specified.
   - Play/pause toggles state correctly. The session timer advances only while playing and stays accurate within tolerance across a pause.
   - Preferences, favourites and the last-used mode persist across reload.
   - PWA: the manifest is valid with the required icons and the service worker registers and controls the page.
   - Offline: after the first load, a reload with the network disabled renders the app and starts audio.
   - Privacy: across a scripted full session (start, switch all modes, adjust controls, rate, export data), zero requests go outside the app's own origin.
   - The console has no uncaught errors during these flows.
- **What makes a good test**: it asserts on observable behaviour, rendered audio for seam 1 and user-visible state and network activity for seam 2, never on internal nodes, private state or component structure. Tests are deterministic, with fixed seeds, and describe what a listener or user would notice.
- **Prior art**: the foundation's facade tests and shared audio-assertion library (handoff 1), and any facade-level mode tests from handoff 3. The listening audit extends that library with loudness and autocorrelation helpers, each tested first against synthetic signals with known defects (a looped buffer, a level-mismatched pair, an out-of-phase stereo signal).
- **Manual QA (not automatable here)**: real-device iOS Safari (including the home-screen PWA), Android Chrome, desktop Safari and Firefox audio. Also backgrounding and lock screen, headphone and Bluetooth device changes, long-session CPU, battery and memory, and a critical listening pass per mode. Record results in a QA matrix in the development-status document with date, device, browser version and outcome.

## Out of Scope

- New modes beyond Deep Focus, Creative, Relax and Sleep.
- New layers, effects or controls not needed to fix an identified quality problem.
- Cloud sync, accounts, server-side anything, or external audio APIs.
- Machine-learning personalisation.
- Native app wrappers (Capacitor, Electron) and app-store distribution.
- Guaranteed background playback where browsers prevent it.
- Any claim of scientific, cognitive or health effects.

## Further Notes

- `instruction.md` governs every trade-off: when a refinement is a choice between a richer sound and lower CPU, or between more variation and stronger mode identity, choose the listening experience and document the trade-off.
- Loudness, spectral and correlation thresholds are design constants that critical listening calibrates. Set them from the refined, approved renders, not before, so the tests lock in a sound the owner has signed off.
- The repo isn't a git repository yet (as of this spec). Before refinement starts, `git init` and commit the pre-refinement state so every sound change can be A/B compared against it.

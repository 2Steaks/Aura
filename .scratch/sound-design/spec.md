# Spec: AURA Sound Design and Generative Environments (Handoff 3)

Status: ready-for-agent

Source: `plan/handoff-3.md`, governed by `instruction.md`. Builds on `.scratch/foundation/spec.md` (handoff 1) and the full layer set and modulation system from handoff 2.

## Problem Statement

By the end of handoff 2, AURA has a capable engine: five layers, a modulation system, reverb and delay, and controlled randomness. But an engine isn't a listening experience. Right now, "Deep Focus" and "Sleep" would just be the same synthesiser at different settings. The obvious shortcut is to change oscillator pitch and volume per mode, and that gives four modes that sound like one patch, or worse, like a set of synth demos. I want four environments I'd actually choose to sit inside for hours. Each should have its own character, a recognisable family resemblance to the others, an evolution that never feels looped, and switches between them that never jolt me. Sleep in particular has to be safe to leave running and has to wind down to silence on its own.

## Solution

A coherent AURA sound design language, plus four signature Soundscapes built from it, one per Mode:

- **A shared language.** Every mode uses one tuning approach, one reverb and space philosophy, one set of rules for spectral safety and one style of slow evolution, so the modes feel like the same product.
- **A distinct identity per mode.** Each mode has its own harmonic vocabulary, frequency profile, modulation character, texture selection, movement parameters and generative variation ranges. They differ in structure, not just in settings.
  - **Deep Focus**: stable, deep, restrained. A drone-led bed with a narrow, open harmonic set, very slow change and no attention-grabbing events.
  - **Creative**: expansive and exploratory. A wider harmonic vocabulary, more frequent (but still gentle) harmonic shifts, more textures and more stereo movement.
  - **Relax**: warm, soft and spacious. Rounded low-mids, gentle tops, long reverb tails, slow breathing movement and no sudden transitions.
  - **Sleep**: minimal, deep and low-stimulation. Sparse pitched content, a soft noise bed, a top end that darkens over time, and modulation that slows across the session.
- **Soundscape Presets that evolve.** Each mode ships one carefully tuned flagship Soundscape, with a format that can hold more later. A Soundscape evolves through slow, weighted, non-repeating scene changes inside the mode's variation ranges.
- **Smooth mode transitions.** Switching mode crossfades harmonically and spectrally over a long, designed transition, never a hard cut.
- **Sleep timer and fade-out.** An optional timer winds the sound down at the end: level, brightness and movement all decrease, ending in true silence and a stopped engine.

## User Stories

1. As a listener, I want each mode to sound unmistakably different within seconds, so that choosing a mode feels meaningful.
2. As a listener, I want all four modes to feel like they belong to the same product, so that AURA has a recognisable sonic identity.
3. As a listener, I want Deep Focus to sound stable and deep, so that it supports long stretches of work without pulling my attention.
4. As a listener, I want Deep Focus to avoid melodic phrases, rhythmic pulses and sudden events, so that nothing in it demands to be listened to.
5. As a listener, I want Deep Focus to have subtle harmonic movement, so that it never feels static or dead.
6. As a listener, I want Creative to feel expansive and exploratory, so that it feels open rather than confining.
7. As a listener, I want Creative to use a wider harmonic palette than Deep Focus, so that it feels more varied and alive.
8. As a listener, I want Creative to bring in additional organic textures, so that the space feels richer.
9. As a listener, I want Relax to sound warm and soft, so that it helps me unwind.
10. As a listener, I want Relax to evolve slowly with no sudden transitions, so that nothing breaks the calm.
11. As a listener, I want Relax to feel spacious, so that it's enveloping rather than close and dense.
12. As a listener, I want Sleep to be minimal and low-stimulation, so that it doesn't keep me awake.
13. As a listener, I want Sleep to sit comfortably in the low and low-mid range with a soft top end, so that it isn't fatiguing at bedtime.
14. As a listener, I want Sleep to be suitable for hours of playback, so that I can leave it running all night.
15. As a listener, I want an optional sleep timer with sensible durations, so that playback ends on its own.
16. As a listener, I want the sleep timer's ending to wind down gradually (quieter, darker, slower) rather than just turning the volume down, so that the ending doesn't wake me.
17. As a listener, I want the sleep timer to end in true silence and then stop the engine, so that nothing keeps playing or using battery overnight.
18. As a listener, I want to cancel or change the sleep timer at any time without an audible jump, so that adjusting it never disturbs me.
19. As a listener, I want an optional fade-out when I stop playback in any mode, so that stopping is always gentle.
20. As a listener, I want switching modes to be a smooth, long crossfade, so that changing environment never jolts me.
21. As a listener, I want a mode switch to move harmonically rather than overlap two clashing chords, so that transitions sound designed.
22. As a listener, I want each Soundscape to keep evolving over long sessions, so that I never notice a loop.
23. As a listener, I want evolution to be slow enough that I rarely notice the changes as they happen, so that the sound stays unobtrusive.
24. As a listener, I want no harsh high frequencies, resonant whistles or boomy sub-bass in any mode, so that every mode stays comfortable at any reasonable volume.
25. As a listener, I want consistent perceived loudness across modes, so that switching mode doesn't make me reach for the volume.
26. As a listener, I want stereo movement that is gentle and immersive on headphones and speakers, so that it never feels disorienting or seasick.
27. As a listener, I want mono playback (a single phone speaker) to still sound full and free of phase cancellation, so that AURA works anywhere.
28. As a listener, I want an intensity control that keeps a mode's character while making it fuller or sparser, so that I can tune it without breaking the environment.
29. As a listener, I want a movement control that scales how much the sound evolves and moves, so that I can choose between calmer and livelier versions of a mode.
30. As a listener, I want a texture control that balances pitched tone against organic texture, so that I can choose more tonal or more textural.
31. As a listener, I want macro controls to stay inside each mode's designed ranges, so that I can't push a mode into something unpleasant.
32. As a listener, I want each listening session to differ slightly from the last, so that AURA feels alive rather than like a recording.
33. As the owner, I want a written sound design language document, so that every future Soundscape follows the same principles.
34. As the owner, I want each mode's design documented (harmonic vocabulary, frequency profile, modulation, textures, movement, variation ranges, and the reasoning), so that I can critique and refine it.
35. As the owner, I want the trade-offs behind major sound choices written down (for example, why the tuning is just intonation and not equal temperament), so that I can challenge weak decisions.
36. As the owner, I want critical listening notes per mode recorded in the development-status document, so that sound quality is judged by ear, not just by tests.
37. As the owner, I want rendered WAV excerpts of each mode and each transition, so that I can compare and critique them offline.
38. As a developer, I want Soundscapes defined as typed declarative data (Presets), so that sound design can change without touching engine code.
39. As a developer, I want a Mode definition to declare its variation ranges, weighted choices and macro mappings, so that the engine generates within designed bounds.
40. As a developer, I want generative choices driven by weights in the Preset, so that handoff 4 personalisation can nudge them without engine changes.
41. As a developer, I want the facade's set mode to accept a mode, optionally with a Soundscape, and handle the transition internally, so that the UI never orchestrates crossfades.
42. As a developer, I want the sleep timer scheduled on the audio clock and controlled through the facade, so that it's testable offline and doesn't depend on throttled UI timers.
43. As a developer, I want the state snapshot to report the current mode, Soundscape, transition progress and sleep-timer remaining time, so that the UI (handoff 5) can display them.
44. As a developer, I want every mode tested with the same seeded offline renders and audio checks, so that sound regressions are caught automatically.
45. As a developer, I want measurable per-mode frequency profiles enforced in tests, so that a mode can't drift out of character unnoticed.
46. As a developer, I want a test proving the modes are measurably distinct from each other, so that "just different settings" can't creep back in.
47. As a developer, I want a test proving long renders don't repeat, so that the no-audible-loop promise is enforced.
48. As a developer, I want the CPU cost of each mode measured against the performance budget, so that richer modes don't break mobile playback.

## Implementation Decisions

- **Sound design language (shared across modes)**:
  - *Tuning*: pitched material uses just-intonation ratios relative to a per-session root note. The root is chosen from a mode-specific range by the seeded random source. Pure intervals beat less and sound calmer than equal temperament for sustained drones and pads. The trade-off is that they don't suit melodic modulation, which AURA doesn't need. Record this in an ADR.
  - *Harmonic motion*: harmony changes by voice-leading. At most one or two voices move at a time, on long glides or crossfades, and voicings are chosen to keep common tones. There are never full chord jumps.
  - *Space*: one shared reverb character (a large, dark, diffuse space) whose size, pre-delay, damping and send levels vary by mode. Delay is used sparingly, filtered and diffuse, never as an audible rhythmic echo.
  - *Spectral safety*: every mode stays under a shared high-frequency ceiling, low-passes its pitched layers and noise, and limits sub-bass energy. Each mode then has its own tighter frequency profile inside those bounds.
  - *Evolution*: a slow "conductor" moves each Soundscape between scene states (voicing, texture mix, filter targets, modulation depths). It uses weighted, non-repeating choices: the last few states are excluded, and dwell times vary inside mode ranges. Every change is a long ramp. Nothing is triggered rhythmically.
  - *Textures*: environmental and organic textures (wind-like air, distant rain-like grain, soft water-like movement, and so on) are synthesised procedurally from the noise and texture layers. No recorded samples, which keeps the app offline, small and endlessly varied. Textures stay abstract and evocative rather than literal field recordings.
  - *Loudness*: every mode is gain-staged to a common integrated loudness target (within a small tolerance), with the limiter as the last line of defence only.
- **Mode definitions**: each Mode definition declares these, and they differ in structure, not just in values:
  - *Harmonic vocabulary*: allowed interval sets and voicings, root range, chord-change density.
    - Deep Focus: open fifths and fourths, no thirds or a very soft third, and a narrow set.
    - Creative: added seconds, sixths and ninths, a brighter colour, and a wider set with more frequent shifts.
    - Relax: warm added-ninth and major-sixth colours in a low-mid register.
    - Sleep: mostly root, fifth and octave, a very low register and very sparse pitched content.
  - *Frequency profile*: target low/mid/high energy bands, spectral-centroid range and high-cut ceiling. The ordering of brightness is Creative > Deep Focus ≈ Relax > Sleep.
  - *Modulation characteristics*: LFO rate ranges, depths and which targets are modulated (filter, amplitude, pan, detune). Sleep has the slowest and shallowest modulation, and Creative the richest.
  - *Texture selection*: which textures are eligible, with weights and level ranges. Deep Focus has a single steady bed, Creative two or three textures in rotation, Relax soft and airy textures, and Sleep a soft low noise bed only.
  - *Movement parameters*: stereo width and pan-motion ranges, and conductor dwell-time ranges (Deep Focus and Sleep longest, Creative shortest).
  - *Generative variation ranges*: bounds for every parameter the conductor may move.
  - *Layer emphasis*: relative levels for foundation, pads, drone/sub-bass, noise and texture. Sleep and Deep Focus are drone-led, Creative is pad- and texture-led, and Relax is pad- and foundation-led.
- **Soundscape Presets**: typed declarative data that references a Mode definition and fixes or narrows its ranges and weights. One flagship Preset per mode ships in this phase, with a format that supports more. Presets contain only data. All behaviour lives in the engine and conductor.
- **Macro parameters**: intensity, movement and texture are mode-relative macros exposed through the existing set-parameter facade. Each Mode definition maps a macro's 0–1 value onto its own ranges (for example, intensity scales layer density and fullness without breaking the frequency profile), so macros can never leave designed bounds. These are the controls handoff 5 surfaces and handoff 4 nudges.
- **Personalisation hook (shape only)**: weighted generative choices and macro defaults live in Preset data, so handoff 4 can supply biases. This phase doesn't build any biasing.
- **Facade changes** (kept small, and backwards compatible with handoff 1 and 2):
  - Set mode takes a mode and an optional Soundscape identifier, and runs a designed transition. The transition lasts on the order of 10–20 seconds and is mode-dependent: Sleep and Relax transition more slowly. Harmony moves by voice-leading towards the new mode while layers, spectra and space crossfade. A mode change during an ongoing transition retargets smoothly from wherever the transition currently is.
  - Sleep timer: set (a duration), cancel and extend. It is scheduled on the audio context clock. The final wind-down phase, lasting several minutes and scaled to the timer length, ramps level to silence, lowers the high-cut and slows modulation together, then stops the engine.
  - Stop gains an optional long fade-out duration.
  - The state snapshot adds the current Soundscape, transition progress and sleep-timer remaining time.
- **Honest limits**: the sleep timer runs on the audio clock, but browsers (iOS Safari in particular) may suspend audio when backgrounded or locked. Handoff 6 handles that lifecycle. This phase documents the limitation and doesn't promise more.
- **Documents**: a sound design language document, a per-mode design sheet covering each of the six required aspects plus its rationale, ADRs (just intonation, procedural textures over samples, the conductor model), and glossary additions (Mode definition, Conductor, Scene, Macro, Transition, Sleep timer, Wind-down).

## Testing Decisions

- **One seam: the engine facade**, confirmed with the owner. Tests create the engine with an offline audio context and a fixed seed, set a mode or Soundscape and macros through the facade, render, and assert on output samples. Tests never inspect Preset data, the conductor or internal nodes directly.
- **What makes a good test**: it states an audible property ("Sleep's spectral centroid stays below Deep Focus's", "a Creative→Sleep switch has no click and no loudness jump", "the timer's wind-down reaches silence by the scheduled time"). It's deterministic for its seed, and it renders long enough for slow evolution to happen: minutes for evolution and non-repetition tests, using the faster-than-real-time offline render.
- **Extensions to the shared audio-checks library** (each one proven against synthetic signals, as in handoff 1): spectral centroid and tilt over time, band-energy profile against a target, short-term loudness and integrated loudness, stereo width and mono-compatibility (mid/side correlation), variation over time (how much the spectral and level envelopes move per window), a repetition detector (autocorrelation of long-window feature envelopes), and a resonance detector (narrow spectral peaks standing well above their neighbours).
- **Tests per mode**: peak, click, NaN and silence checks on long renders; frequency profile within the mode's targets; no harsh highs above the shared ceiling and no excess sub-bass; no narrow resonances; integrated loudness within tolerance of the common target; mono-compatible; measurable evolution but under the mode's maximum rate of change; no detectable repetition across a multi-minute render.
- **Tests across modes**: modes are measurably distinct on a combined feature vector (centroid, band profile, modulation rate, stereo width, event density), with a minimum separation between every pair, and the expected brightness order holds. Two different seeds of the same mode produce different but in-character renders.
- **Transition tests**: every ordered mode pair switches with no discontinuity and no loudness jump beyond tolerance during the transition. Retargeting mid-transition is also click-free.
- **Macro tests**: sweeping each macro across 0–1 keeps every mode inside its frequency profile and loudness tolerance, and changes the intended measure in the intended direction (intensity raises density and level within bounds, movement raises variation, texture shifts the tonal/noise balance).
- **Sleep timer tests**: the wind-down starts at the scheduled audio time, reduces level, centroid and variation monotonically (within smoothing tolerance), reaches silence by the end, and leaves the engine stopped. Cancelling or extending mid-wind-down recovers smoothly with no click.
- **Performance**: a measurement of render cost per mode, recorded against the handoff 1 performance budget. This is a recorded check, not a pass/fail unit test.
- **Prior art**: the handoff 1 foundation facade tests and audio-checks library, and the handoff 2 layer and modulation tests. All extend the same harness.
- **Listening check**: WAV excerpts of every mode, every transition and a sleep wind-down are rendered, and critical-listening notes are recorded. Automated tests are necessary, not sufficient.

## Out of Scope

- Personalisation logic, ratings and preference biasing: handoff 4. Only the data shape that allows it is in scope.
- Mode selector UI, macro sliders, timer UI and visualisation: handoff 5. Sound behaviour is exercised through the facade and the existing bare shell.
- Persisting the selected mode, Soundscape, macros or timer: handoff 6.
- Background playback, lock-screen behaviour and interruption handling: handoff 6.
- More than one Soundscape per mode, and user-created Presets.
- Recorded samples or field recordings.
- Any claim that a mode improves focus, creativity, relaxation or sleep.

## Further Notes

- `instruction.md` governs: four exceptional environments over many mediocre ones. Spend the time on tuning the four flagship Soundscapes by ear rather than on adding Presets.
- This phase depends on handoff 2's layers and modulation system. If any layer can't deliver what a mode needs (for example, the texture layer can't produce a convincing soft rain-like grain), raise it and fix it in the engine rather than working around it in Preset data.
- Mode descriptions in docs and UI copy should describe character ("steady, deep, low-key"), never effects ("boosts concentration").
- Numeric targets (centroid ranges, loudness target, transition times, wind-down lengths) are starting points to be refined by listening. Tests keep their own expected bounds, which are deliberately looser than the design targets, so that tests stay at the facade seam. The documentation records the final tuned values.

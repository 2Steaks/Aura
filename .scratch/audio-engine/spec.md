# Spec: AURA Audio Engine (Handoff 2)

Status: ready-for-agent

Source: `plan/handoff-2.md`, governed by `instruction.md`. Builds on `.scratch/foundation/spec.md` (engine facade, master bus, layer contract, parameter system, seeded random source, offline-render harness, audio checks library).

## Problem Statement

After the foundation, AURA can make one soft, drifting sound safely. But one layer isn't a soundscape. What I want from AURA is the sense of being inside something deep, spacious and alive that keeps changing without ever drawing attention to itself. Right now there's no foundation bed, no pads, no low end, no air or texture, no stereo space, no reverb, and nothing that evolves the sound over minutes and hours. If the engine is built quickly with oscillators and random numbers, it'll sound like a synth demo: audible loops, beating and resonant peaks, hiss, harsh highs, sudden jumps. The next phase (designing the four modes) can only be as good as the engine underneath it. That engine needs the expressive range, the controlled generative behaviour and the safety guarantees that let sound design focus on taste, not on fighting the tools.

## Solution

A complete procedural engine behind the existing engine facade, which stays unchanged in shape:

- Five sound layers built on the layer contract (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture), each independently adjustable. A modulation and movement system shapes all of them.
- A shared space stage (stereo movement, reverb and delay) that places the layers in one coherent acoustic space.
- A generative director that slowly evolves harmonic combinations, timbre, filter movement and density, using controlled randomness inside designed ranges. It never repeats a recognisable pattern and never makes sudden changes.
- A typed **Soundscape configuration**: the data shape that describes harmonic vocabulary, frequency profile, modulation character, texture selection and variation ranges. Handoff 3 writes one per mode. This phase ships one neutral, high-quality default soundscape so the engine can be heard and tested.
- Audio parameter documentation, test coverage at the facade seam, measured performance numbers, and a working demonstration with per-layer controls.

## User Stories

1. As a listener, I want a continuous atmospheric foundation layer, so that there's always a soft, enveloping bed of sound under everything else.
2. As a listener, I want harmonic pads that slowly change chords, so that the sound feels musical and alive without becoming a melody.
3. As a listener, I want pad chord changes to cross-fade over many seconds, so that I never hear a moment when the harmony "switches".
4. As a listener, I want pad voicings to use consonant, well-spaced intervals, so that there's no muddy low-register clustering or harsh beating.
5. As a listener, I want a deep drone and sub-bass layer, so that the soundscape feels grounded and physically present.
6. As a listener on phone speakers or small headphones, I want the low end to still be perceptible (through upper harmonics of the drone), so that the sound doesn't go thin when sub frequencies can't be reproduced.
7. As a listener on good headphones, I want sub-bass that's controlled and never boomy, so that long sessions aren't fatiguing.
8. As a listener, I want an organic noise layer (rain-like, wind-like and air-like colours), so that the soundscape has breath and texture, not just tones.
9. As a listener, I want noise to be coloured and gently filtered, never raw white noise, so that it never sounds like hiss or static.
10. As a listener, I want noise to swell and recede slowly, so that it feels like weather and not a constant fan.
11. As a listener, I want an environmental texture layer of sparse, soft, procedurally generated events (tonal glints, soft grains, distant resonances), so that the space feels inhabited and three-dimensional.
12. As a listener, I want texture events to be irregular in timing, pitch, position and level, so that I never notice a pattern or a loop.
13. As a listener, I want texture events to have soft attacks and natural decays, so that none of them startle me or grab my attention.
14. As a listener, I want slow stereo movement, so that the sound feels wide and immersive on headphones.
15. As a listener, I want stereo movement that stays mono-compatible, so that the sound doesn't collapse or phase-cancel on a single speaker.
16. As a listener, I want a shared reverb that places every layer in one believable space, so that the layers blend instead of sounding stacked.
17. As a listener, I want a subtle delay that adds depth without audible rhythmic echoes, so that the space feels larger without introducing a beat.
18. As a listener, I want filter cutoffs to evolve slowly, so that the timbre opens and closes over minutes.
19. As a listener, I want harmonic combinations to keep evolving over long sessions, so that the soundscape at minute 90 isn't the same as at minute 5.
20. As a listener, I want no audible repetition even over hours, so that the sound never reveals itself as a loop.
21. As a listener, I want all generative changes to be slow and smooth, so that the sound stays in the background of my attention.
22. As a listener, I want no clicks, pops, zipper noise or sudden level changes, even when layers, chords or parameters change, so that the illusion is never broken.
23. As a listener, I want no harsh high-frequency content, so that the sound stays comfortable at any volume.
24. As a listener, I want no resonant whistling or ringing filter peaks, so that nothing pierces the soundscape.
25. As a listener, I want overall loudness to stay stable over time, so that I never need to reach for the volume control.
26. As a listener, I want the output to stay protected from clipping and excessive levels however the layers are set, so that it's always safe to listen to.
27. As a listener, I want to adjust each layer's level independently, so that I can shape the mix to my taste.
28. As a listener, I want to mute any layer to silence smoothly, so that I can strip the sound down without a click.
29. As a listener, I want to adjust intensity, brightness, movement, density and space as high-level macros, so that I can shape the sound without needing synth knowledge.
30. As a listener, I want macro changes to glide over a few seconds, so that adjusting them feels organic.
31. As a listener, I want switching between soundscape configurations to cross-fade smoothly, so that changing modes later never feels abrupt.
32. As a mobile listener, I want the engine to run efficiently, so that my battery isn't drained and audio doesn't glitch.
33. As a listener on a low-powered device, I want the engine to degrade gracefully (fewer voices, simpler reverb) instead of crackling, so that the sound stays clean.
34. As a sound designer (handoff 3), I want a typed soundscape configuration that defines harmonic vocabulary (tuning root, scale or pitch set, allowed chord shapes, voicing ranges, chord-change rate), so that each mode can have its own musical language.
35. As a sound designer, I want the configuration to define a frequency profile (spectral tilt, low-cut and high-cut, per-layer band emphasis), so that each mode can sit in its own spectral space.
36. As a sound designer, I want the configuration to define modulation character (LFO rates, depths and shapes, drift amounts, stereo movement range), so that modes differ in how they move, not just what they play.
37. As a sound designer, I want the configuration to define texture selection (which noise colours and texture event types are enabled, and how often), so that each mode has its own sonic materials.
38. As a sound designer, I want the configuration to define variation ranges (minimum and maximum bounds, rate of change) for every generative decision, so that randomness is always designed and never unbounded.
39. As a sound designer, I want configurations to be validated, with out-of-range values clamped to safe bounds, so that a bad preset can't produce harsh or dangerous output.
40. As a sound designer, I want a high-quality neutral default soundscape, so that I have a reference to design the four modes against.
41. As a developer, I want the engine facade's public shape to stay the same as in the foundation (start, stop, set mode, set layer level, set parameter, state snapshot, dispose), with soundscape loading added if needed, so that the UI and personalisation phases aren't disrupted.
42. As a developer (handoff 4), I want every personalisable dimension (texture, intensity, movement, brightness, space) exposed as a facade parameter with documented ranges, so that personalisation can nudge generation without touching internals.
43. As a developer (handoff 5), I want the state snapshot to expose slow-moving generative state (current harmonic centre, per-layer activity, movement phase, overall level), so that the visualisation can be driven by real audio parameters.
44. As a developer, I want all generative decisions to draw from the injected seeded random source, so that any render can be reproduced exactly for debugging and testing.
45. As a developer, I want the generative director's timing to come from the audio clock, not UI timers, so that evolution stays smooth even when the main thread is busy or throttled.
46. As a developer, I want the random source to support constrained helpers (bounded random walks, weighted choice without immediate repetition, smoothed noise), so that "controlled randomness" is built once and used everywhere.
47. As a developer, I want a clear rule on which DSP uses native nodes and which uses AudioWorklet, so that worklet complexity is only paid for where it improves quality.
48. As a developer, I want a fallback if AudioWorklet fails to load, so that the engine still produces sound, perhaps simplified.
49. As a developer, I want per-layer voice and node budgets enforced, so that CPU use stays within the performance budget from the foundation.
50. As a developer, I want nodes from finished texture events and released voices to be disconnected and released for garbage collection, so that long sessions don't leak memory or CPU.
51. As a developer, I want audio parameter documentation listing every facade parameter, layer parameter and soundscape configuration field with range, default, unit, smoothing time and audible effect, so that sound design and personalisation work from facts.
52. As a developer, I want tests proving each layer is independently controllable through the facade, so that "independently adjustable" is verified.
53. As a developer, I want long-render tests (several minutes of offline audio) checking peak, clicks, NaN and silence, so that slow-evolving faults are caught.
54. As a developer, I want tests proving the soundscape evolves measurably over time but within bounds, so that "continuously evolving" and "unobtrusive" are both enforced.
55. As a developer, I want a repetition test that compares windows across a long render, so that obvious loops are detected automatically.
56. As a developer, I want spectral-balance tests on the default soundscape, so that harsh highs and excessive sub-bass are caught.
57. As a developer, I want worst-case stress tests (all layers and macros at maximum, rapid parameter changes, rapid soundscape switching), so that the limiter and smoothing hold under abuse.
58. As a developer, I want measured performance numbers (offline render speed relative to real time, node counts, live CPU observations on desktop and an iPhone), so that efficiency claims are backed by evidence.
59. As the owner, I want a working demonstration page with per-layer level sliders, macro controls and a seed control, so that I can hear and judge the engine before sound design begins.
60. As the owner, I want rendered WAV reference files of the default soundscape and of each layer soloed, so that I can listen critically to exactly what the tests checked.
61. As the owner, I want a critical listening pass recorded in the development-status document, with known weaknesses noted honestly, so that "done" means "sounds good", not just "tests pass".
62. As the owner, I want the changelog, glossary and ADRs updated for new concepts and decisions, so that later phases inherit the reasoning.

## Implementation Decisions

- **Facade unchanged in shape.** All new capability goes behind the existing engine facade. The only addition allowed is loading a Soundscape configuration, either as a new facade method or as the payload behind set mode. Pick whichever keeps the facade smallest, and record it in an ADR. UI, personalisation and tests never touch layers, nodes or the director directly.
- **Layers** (each implements the foundation's layer contract, connects to the space stage or master bus, and has typed, clamped, smoothed parameters):
  - *Atmospheric foundation*: a wide, slowly breathing bed. Detuned or spectrally rich sources go through gentle low-pass filtering, with slow amplitude and filter drift. It replaces the foundation's single layer, or absorbs it.
  - *Harmonic pads*: a polyphonic voice pool with a fixed maximum voice count. Chords come from the configured harmonic vocabulary. Voice-leading prefers common tones and small movements, and chord changes are long overlapping cross-fades. Voicings respect register-dependent minimum spacing, so there's no low-register mud.
  - *Deep drone / sub-bass*: a root-anchored drone with optional fifth. A sub component is kept below the low-pass, and a gently saturated or harmonic upper component carries perceived bass on small speakers. The sub stays mono. A high-pass at the configured low-cut prevents inaudible energy from eating headroom.
  - *Organic noise*: coloured noise (pink, brown and band-limited variants) with slow, multi-band filter motion and amplitude swells. It never outputs raw white noise.
  - *Environmental texture*: a sparse event scheduler that triggers short, soft, procedurally synthesised events (tonal glints, filtered grains, distant resonances). Each event's time, pitch (taken from the harmonic vocabulary), pan, level and decay are drawn from configured ranges. There's a hard cap on concurrent events, and finished events are released.
  - *Modulation and movement system*: a shared LFO and drift bank. Sources include slow LFOs, bounded random walks and smoothed noise. A routing table maps sources to layer parameters, with depth limits from the configuration. Stereo movement and evolving filters live here.
- **Space stage**: a shared send/return reverb and a subtle delay, both filtered on the return to keep highs soft. Each layer has its own send level. The reverb uses a convolver with a procedurally generated impulse response, built at start from the seeded random source and the configuration's space parameters. That means no audio asset files, which suits offline use. The delay uses long, non-tempo times with modulation and high-damped feedback, so there are no rhythmic echoes. Stereo width is managed so the sum stays mono-compatible.
- **Generative director**: the component that evolves the soundscape. It runs on the audio clock with lookahead scheduling (it schedules parameter automation ahead of time, not live per frame). It owns slow decisions: chord progression, filter targets, density and noise swells, texture event timing. Every decision is a bounded random walk or weighted choice within the configured variation ranges, with anti-repetition memory. Changes are scheduled as long ramps.
- **Controlled randomness utilities**: these extend the foundation's seeded random source with bounded random walk, weighted choice without immediate repeats, smoothed value noise and jittered intervals. Nothing in the engine calls an unseeded random source.
- **Soundscape configuration**: a typed, validated data structure with sections for harmonic vocabulary, frequency profile, modulation character, texture selection, variation ranges, per-layer defaults and space. Validation clamps every field to engine-safe bounds. One default soundscape ships in this phase, and handoff 3 adds the four mode soundscapes. Switching soundscapes cross-fades over a multi-second transition. Old voices release while new ones start, and peak level stays bounded during the overlap.
- **Macros**: intensity, brightness, movement, density, space and texture balance. These are high-level facade parameters, mapped inside the engine to many layer and modulation parameters. They're the dimensions personalisation will nudge in handoff 4.
- **Gain staging and safety**: every layer has a documented nominal level. The summed nominal mix leaves headroom before the foundation's master limiter, so the limiter stays mostly inactive in normal use. A gentle master high-shelf/low-pass and a high-pass act as spectral guardrails (no harsh highs, no subsonic energy). Filter resonance (Q) values are capped per filter type to prevent whistling.
- **Native vs AudioWorklet**: native nodes (oscillators, biquads, convolver, delay, stereo panner, gain) by default. AudioWorklet is used for coloured noise generation, and for any generator where native nodes cause quality problems (for example, per-sample smoothed random sources if native automation isn't smooth enough). If the worklet fails to load, the engine falls back to buffer-based noise sources. Tone.js isn't introduced unless an ADR justifies it.
- **Performance**: per-layer voice and node caps live in the configuration's safe bounds. There's a quality tier (full, reduced), selectable through the facade, that reduces pad voices, texture density and reverb length. Detecting device capability automatically is optional in this phase, but the tier switch has to exist. Released nodes are disconnected promptly.
- **State snapshot additions**: current harmonic centre and chord, per-layer activity level, movement phase, smoothed overall output level, and active quality tier. These are read-only and slow-moving, suitable for the handoff 5 visualisation.
- **Documentation**: an audio parameter reference covering every facade parameter, macro, layer parameter and soundscape configuration field, with range, default, unit, smoothing time and audible effect. Glossary additions: Soundscape configuration, Generative director, Macro, Space stage, Voice, Texture event, Variation range, Quality tier. ADRs: soundscape loading through the facade; procedural reverb impulse response; native vs worklet rule with fallback; audio-clock lookahead scheduling.
- **Demonstration**: the app shell gains a developer demo view with start/stop, per-layer level sliders, macro sliders, a seed input, a quality tier toggle and a live readout of the state snapshot. This view isn't the final UI (handoff 5).

## Testing Decisions

- **One seam: the engine facade**, as agreed in the foundation and confirmed for this phase. Tests create the engine with an offline audio context and a fixed seed, load a soundscape configuration, drive facade methods on a schedule, render, and assert on output samples and the state snapshot using the shared audio checks library. No test reaches layers, worklet processors, the director or internal nodes. To test a layer on its own, set all other layer levels to zero through the facade.
- **What a good test looks like**: it states audible behaviour ("pads soloed for 3 minutes have no discontinuity above threshold", "muting noise fades it to silence within the smoothing time", "spectral high-band energy of the default soundscape stays below X dB relative to mid"), it's deterministic, and it renders long enough to exercise slow evolution. Tests don't assert exact sample values (except the same-seed reproducibility test), so sound design can be retuned without rewriting tests.
- **Test groups**:
  - *Layer independence*: each layer soloed is non-silent and passes the peak, click, NaN and spectral checks. Each layer muted contributes no energy (verified by comparing renders).
  - *Long-run quality*: multi-minute renders of the default soundscape pass peak, click, NaN, denormal and unintended-silence checks. Loudness (windowed RMS) stays within a narrow band over time.
  - *Evolution*: spectral and level descriptors measured in windows across a long render show change above a minimum, with every window-to-window change below a maximum (evolving but unobtrusive).
  - *Non-repetition*: windowed descriptors are compared across a long render, and no pair of distant windows matches above a similarity threshold. This catches obvious loops, and the shared checks library gains this assertion.
  - *Spectral guardrails*: high-band energy and sub-band energy stay inside configured limits. No narrow resonant peak stands above a threshold.
  - *Stereo*: the left/right difference shows movement over time, and the mono sum loses no more than a set amount of energy relative to stereo.
  - *Transitions*: switching soundscape configurations and making large, instant macro changes produce no discontinuities and keep peak level bounded during the cross-fade.
  - *Stress*: all layers and macros at maximum, rapid repeated parameter changes, and rapid repeated soundscape switching. Output never exceeds the limiter ceiling and never produces NaN.
  - *Reproducibility*: the same seed and the same schedule produce sample-identical renders, and different seeds produce measurably different renders.
  - *Configuration validation*: out-of-range soundscape values are clamped, observable through the state snapshot and through output staying within guardrails.
  - *Fallback*: with worklet loading forced to fail through an engine creation option, the engine still produces non-silent, guardrail-compliant output.
  - *Resource hygiene*: a long render with a high texture density shows the node count reported in the state snapshot staying bounded. Dispose after a long render is clean.
- **Performance measurement**: a benchmark renders a fixed length (for example, 60 seconds) through the facade at each quality tier and records the real-time factor. Results are written to the development-status document. Live CPU on desktop Chrome and iPhone Safari is measured manually and recorded. The benchmark is a measurement, not a pass/fail gate, apart from a generous floor that catches severe regressions.
- **Prior art**: the foundation's offline-render facade tests and the shared audio checks library (`.scratch/foundation/`). This phase extends that library with windowed descriptors, similarity comparison, stereo/mono checks and resonance-peak detection. Each new check is proven against synthetic signals with known defects, as in the foundation.
- **Listening check**: WAV renders of the default soundscape (full mix, several minutes) and each layer soloed are produced from the harness. A critical listening pass is recorded in the development-status document before this phase is called done.

## Out of Scope

- The four mode soundscapes (Deep Focus, Creative, Relax, Sleep), their distinct vocabularies, presets, sleep fade-out and sleep timer: handoff 3. This phase only ships the neutral default soundscape and the configuration shape.
- The personalisation model and any mapping from preferences to macros: handoff 4. This phase only exposes the macros.
- Final UI, visualisation and mode selector: handoff 5. The demo view here is developer-facing.
- IndexedDB persistence, PWA and offline caching, and full lifecycle handling (interruptions, device changes, mobile backgrounding): handoff 6.
- Sample-based or recorded audio assets. All sound is synthesised procedurally.
- Automatic device-capability detection for quality tiers (the manual tier switch is in scope).

## Further Notes

- `instruction.md` is the bar: a passing test suite isn't enough. If a layer sounds synthetic, thin or fatiguing in the listening pass, it isn't done.
- Sound-engineering trade-offs to keep in mind:
  - Long reverb tails and dense pads compete for headroom and blur harmony. The director's chord-change rate and the reverb length should be tuned together.
  - Detuning adds width but causes beating. Keep detune within ranges where beating is slow (well under 1 Hz on sustained tones).
  - Sub-bass is inaudible on phone speakers, so perceived low end must come from harmonics and not from raising sub level.
  - The non-repetition test catches loops but not "samey" sound. Judging that stays with the listening pass.
- Never claim scientific or cognitive benefits in docs, parameter names or the demo UI.
- Implementation issues go under `.scratch/audio-engine/issues/`, following the issue-tracker conventions.

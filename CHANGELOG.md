# Changelog

All notable changes to AURA are recorded here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). AURA has no published releases yet, so everything sits under *Unreleased* until the first tagged version.

Entries describe what changed for the listener or the developer. Sounds are described by what they sound like, never by claimed effects on the listener.

## [Unreleased]

### Added
- Deep drone and sub-bass (audio-engine ticket 04): a third Layer, `deep-drone`, an octave below the shared root. A steady mono sub sine, plus a harmonic body (2nd–10th harmonics, no fundamental) that carries the bass on phone speakers, plus an optional fifth. All of it is high-passed at the soundscape's low cut. It sits about 3 dB under the pad, with the sub at 3.7% of the full mix's energy. Parameters: `sub`, `fifth`, `brightness`, `movement`. Not yet assessed by ear, including on a phone speaker.
- Atmospheric foundation (audio-engine ticket 03): a second Layer, `atmospheric-foundation`. It's a wide, dark, slowly breathing bed under the pad: root, fifth and octave as detuned pairs of a rich wave, under a 24 dB/oct low-pass, spread wide. It sits about 4 dB under the pad. Its filter, level and stereo position all move, never abruptly. Parameters: `brightness`, `movement`, `width`. Not yet assessed by ear.
- Modulation bank and control clock (ticket 03, ADR 0007): shared slow-movement sources (two slow LFOs, two smoothed-noise drifts, and brightness and swell walks bounded by the soundscape's variation ranges), scheduled ahead on the audio clock from a fixed grid, so renders stay sample-identical. The foundation is the first Layer moved by it.
- Shared harmonic centre: the engine chooses the root once, and every Layer plays in that key. The pad no longer picks its own root, so each Seed's pad may sit on a different root than before (same character).
- Snapshot: `harmony.rootHz`, `movement` (slow phase, brightness walk, swell in dB) and `activity` per Layer (0–1, from level and fade state), for the coming visualisation.
- Master bus output gate: after a stop, it closes over the last 10 ms before the 2.5 s deadline, so the output is exactly zero by then whatever was playing. It only ever touches the bus filters' ring-down, below −130 dBFS.
- Space stage (audio-engine ticket 02): every Layer now sits in one shared room. The reverb uses a procedurally generated stereo impulse response, built from the Seed and the soundscape's space settings, with no audio files (ADR 0006). It decays to −60 dB at 4.5 s in the neutral soundscape and darkens as it decays. The return is high-passed at 140 Hz and low-passed at 4.5 kHz. A subtle cross-fed stereo delay at long, unrelated, slowly wandering times adds depth and feeds the reverb, so echoes blur rather than repeat. Each Layer has `reverb-send` and `delay-send` Parameters (0.85 and 0.45 in the neutral soundscape). The pad now sounds wider and softer-edged: about 1.5 dB louder in RMS, with the stereo image moving over 5.2 dB instead of 3.3 dB. Not yet assessed by ear.
- Audio checks: mono fold-down loss, stereo movement and rhythmic-pattern (periodicity) assertions, each proven against synthetic defects.
- Soundscape configuration (audio-engine ticket 01): a typed description of a soundscape (harmony, frequency profile, modulation, texture, variation ranges, starting Layer values, space). `createEngine({ soundscapes })` takes one per Mode, and `setMode` selects it (ADR 0005). Every value is clamped to engine-safe bounds (`SOUNDSCAPE_BOUNDS`), so a bad preset can't sound harsh. The snapshot reports the validated soundscape and the Seed. A neutral default ships, holding the harmonic pad's own values, so the pad renders sample-identically to before.
- The harmonic pad reads its roots, chord shape, voicing register, drift rate and depth, stereo width and brightest cutoff from the loaded soundscape.
- Controlled-randomness helpers: bounded random walk, weighted choice without immediate repeats, smoothed value noise, jittered intervals. Lint forbids `Math.random` in the engine.
- Developer demo view in the app: start/stop, seed, layer level and parameter sliders, live output level and snapshot readout.
- Sub-sonic high-pass on the master bus (25 Hz, 2nd-order Butterworth, before the limiter): rumble and DC no longer use up headroom or push the limiter. Inaudible on today's sound (−0.02 dB at the pad's lowest root).
- First real AURA layer, the harmonic pad (ticket 06): a soft, warm chord of just-intoned partials (root, fifth, octave, ninth, twelfth, double octave) on a seeded root. Its detuned oscillator pairs beat slowly, and level, pitch, stereo position and a gentle low-pass filter all drift on slow, unrelated, seeded cycles. Two Parameters: `harmonic-pad.brightness` (filter cutoff) and `harmonic-pad.movement` (depth of all drift; 0 holds it still). The app's Start button plays it. Not yet assessed by ear: a listening pass is pending.
- Output meter: `engine.getOutputLevel()` returns the peak and RMS (dBFS) of the most recent ~43 ms of actual output, from a per-channel meter tap on the master bus.
- Engine parameter system and layer contract (ticket 05): typed Parameters with safe ranges and defaults, clamping of out-of-range values, smoothed `setLayerLevel` and `setParameter`, `setMode` for the four Modes (selection only, no sound differences yet), a read-only `getState()` snapshot, and an injectable seeded random source (`createRandomSource`) so the same Seed renders identically.
- Output safety (ticket 04): a master bus with a compressor-based safety limiter and a soft-clip backstop that holds output under the −1 dBFS ceiling even at +60 dB overdrive. Start fades in over 3.5 s; stop fades to exact silence within 2.5 s; `dispose()` mutes click-free in 30 ms and leaves the engine inert (safe to call twice).
- Test support in `src/testing/`: audio assertions (peak, RMS, clicks, NaN/Inf/denormal, silence, spectral balance, `spectralCentroid`, `bandShare`), `levelOverTime` (windowed RMS/peak series), a shared render harness (`offlineContext`, `at`, `onQuantum`) and opt-in WAV export.
- A performance-budget test that counts every node and oscillator the engine creates.
- Foundation documents: technical architecture (`docs/architecture.md`), roadmap (`docs/roadmap.md`), dependency strategy (`docs/dependency-strategy.md`), development checklist (`docs/development-checklist.md`) and development status (`docs/development-status.md`).
- `GLOSSARY.md` with AURA's core domain language (now including Bloom).
- Architecture decision records in `docs/adr/`: engine/UI separation, injected audio context, Vitest browser mode over a Node Web Audio polyfill, and the Tone.js policy.

### Changed
- Performance budget: live nodes raised from 150 to 175 (architecture §11 explains why, and the conditions: ticket 06's pad rewrite designs to it, and ticket 10 measures real audio-thread load). The oscillator, LFO and convolver caps are unchanged.
- The pad's pitch drift shares its depth gains between partials moving the same way (2 fewer nodes, same sound). The space stage's delay is high-passed once on its input instead of in each feedback line (2 fewer nodes; echoes still darken with each pass).
- A Layer level or send set to 0 now reaches exact silence (after seven smoothing time constants, 0.7 s for a level) rather than approaching it forever.
- The pad's start/stop lifecycle moved into shared Bloom code (`layers/bloom.ts`), with no change in behaviour.
- Stop's fades now end 30 ms (was 20 ms) before the documented 2.5 s fade-out. With the space stage's long tails, Chromium keeps processing the master bus, and its filters take about 24 ms to ring down to exact zero.
- A restart during a fade-out now reverses the fade: the same chord swells back from wherever it had faded to, instead of a new chord fading in over the old one. A Layer never sounds two Blooms at once, so restarts no longer briefly double the pad's cost (18 LFOs against a budget of 16).
- Harmonic pad brightness now sweeps evenly in pitch: the cutoff is ramped in the log domain (filter detune in cents) instead of in hertz, which rushed through the low octaves.
- Harmonic pad drift uses 9 shared LFOs instead of 20 (partials sharing one move in opposite directions). Per Bloom: 12 sounding oscillators, 9 LFOs, 68 nodes.
- Gain staging: the pad now carries its own headroom (peaks around −20 dBFS before the bus) and the master gain is a unity trim. The output level is unchanged.
- The app reads whether it is playing from the engine's own state snapshot instead of keeping a separate flag.
- Engine structure: `src/engine/index.ts` is a pure re-export (the facade lives in `engine.ts`); the test-only drive control is no longer part of the public `EngineOptions`; lint forbids imports leaving `src/engine/` and engine imports other than `index.ts`.

### Fixed
- The harmonic pad's low-pass filter was slightly resonant: Web Audio's low-pass Q is in dB, so the intended soft Q of 0.6 was really ~1.07, with a small peak at the cutoff. It is now the intended soft corner.
- Same-seed renders weren't sample-identical once three or more sources fed one node (Chromium sums them in a varying order). Sources are now summed in a fixed order (`src/engine/mix.ts`), for the pad's partials and drifts and for the Layers into the master bus.

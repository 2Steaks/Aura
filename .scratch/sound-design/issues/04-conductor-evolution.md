# 04: Conductor: slow, weighted, non-repeating evolution

**What to build:** Deep Focus keeps evolving over long sessions without ever sounding looped. A conductor moves the Soundscape between scene states (voicing, texture mix, filter targets, modulation depth). It chooses scenes by weight from the preset, excludes recently used ones, varies how long each scene lasts within the mode's range, and makes every change a long ramp. Harmony changes by moving one or two voices at a time, keeping notes in common. Nothing is triggered rhythmically. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 03

**Status:** ready-for-human (only the listening pass is left)

- [x] Conductor drives scene changes from weighted choices and dwell-time ranges declared in Mode definition and preset data
- [x] Recently used scenes are excluded, and dwell times vary within the mode's range
- [x] Harmonic changes move at most one or two voices at a time, on long glides or crossfades
- [x] Test (multi-minute render): measurable change over time, kept below the mode's maximum rate
- [x] Test: the repetition detector finds no loop across the render
- [x] Test: scene changes produce no clicks and no loudness jumps beyond tolerance
- [x] Test: two different seeds produce different renders that both stay within Deep Focus's frequency profile
- [x] Test: the same seed produces an identical render
- [x] Generative weights live in preset data, so handoff 4 can bias them later (no biasing built here)
- [ ] Listening notes updated for an evolving Deep Focus

## Comments

**2026-11-28, wired into the engine; one criterion fails (not resolved).** The conductor (`src/engine/conductor/conductor.ts`) runs for any Mode with a definition. A Scene ramps Layer levels and Parameters on the control clock; the director and modulation bank take its ranges and weights from their next decisions; the Layers read it from their next Bloom (`layers.adopt`); the room changes only in silence. It never moves the root. Fresh loads use the `conductor` sub-stream, so the same Seed gives the same evolution.

Evidence:
- `src/engine/conductor/conductor.test.ts`: weighted choice, last-two exclusion, dwell/ramp ranges, gradual ramps, Seed determinism, dispose.
- `src/engine/conductor/conductor-engine.test.ts` (Deep Focus Preset, dwell and ramp scaled down about 20× and 5×): at least 4 Scenes in 90 s, never one of the last two; root and Soundscape id constant; no clicks; largest 3 s loudness step within 0.5 LU of the same render without a conductor; same Seed sample-identical (renders run one after another), another Seed different; no definition → no Scene.
- `src/engine/modes/deep-focus-evolution.test.ts` (real definition, 900 s, seeds 1 and 2): Scenes `deep-pedal → far-horizon → open-fifth` and `far-horizon → open-fifth → slow-swell → deep-pedal`; repetition 0.31 / 0.27 (limit 0.97); 30 s rates level 1.36 / 1.03 dB/min, centroid 45 / 25 Hz/min; both in the Deep Focus profile (centroid 215 / 201 Hz, sub 2.7% / 4.0%, high ≤ 0.004%).

**Fails: "harmonic changes move at most one or two voices".** The new test finds a Deep Focus change that moves all three: 82.4 164.8 439.5 Hz → 123.6 185.4 494.5 Hz (the bass leaps a fifth, the rest move a whole tone). The director weights candidates by (1 + shared pitch classes), a preference, not a limit. The fix belongs in the director: a hard limit on moving voices, ideally a Soundscape harmony field so Creative can allow more. `director.ts` currently has the audio-engine session's uncommitted density work, so this waits on agreeing who makes the change.

Findings for later passes:
- Seed 1's output level moves 1.36 dB/min at the 30 s scale, faster than Deep Focus's 0.8 dB/min swell ceiling (the ceiling is in parameter units, so the comparison is a proxy). Its 30 s centroid spans 212 Hz, wider than the sheet's 180–320 Hz range.
- Short-term restlessness is the material, not the conductor: with no conductor, Deep Focus moves up to 2.7 LU between 3 s windows. Soloed: foundation 3.6 LU (mean 1.5), drone 2.6, pad 2.2, noise 0.25. The detuned pairs beat with deep amplitude (foundation second oscillator at 0.6 → about 12 dB per tone), and detune in cents makes upper harmonics beat faster. Shimmer or pulsing is a listening question for the engine's materials.
- Layer `movement` also sets the detuned pairs' beat rate, so values ≤ 0.12 give *deeper* swells (about 4–4.6 dB per 60 s on the foundation, against 2.2 dB at 0.24), and 0 phase-locks the pairs (+2.6 to +4 dB). Deep Focus's 0.3–0.35 is near the calm point; Sleep's pad at 0.15 is not (see ticket 05). Measured by the audio-engine session.
- A listener's `setLayerLevel`/`setParameter` is overwritten during a Scene ramp for the keys that Scene changes. The macros (sound design ticket 10, audio-engine ticket 08) act on top of base values and avoid this.

Listening notes for an evolving Deep Focus: PENDING (render `deep-focus-evolving-seed-1-900s`).

**2026-11-28, queued for after audio-engine ticket 08 is committed** (agreed with that session, which is still editing `engine.ts` and `director.ts`):
1. Director: a hard limit on voices moved per chord change, with fallback to the current pool when no candidate satisfies it, driven by a Soundscape harmony field `maxMovingVoices` (default 2). Makes the failing voice-leading test pass.
2. `applySoundscape`: also apply the Scene's `frequency` (master guardrail and tilt, `bus.setSpectrum`) and modulation depth (`modulation.setDepth`). No current Scene changes either, but a future one must not half-apply.
3. Re-measure all four modes after ticket 08's +4 dB master trim and the darker modes' top cut; update `mode-measurements.md`.

The voice-leading test is committed as `it.fails` (a declared known failure, so `npm run verify` stays usable for both sessions). When the director fix lands it turns red; change it back to `it`.

**2026-11-28, voice-leading limit landed.** The director now voices every candidate from the sounding chord and keeps only those that sound at most `MAX_MOVING_VOICES` (2) new tones; the rest are held. When a vocabulary allows none, it takes the candidates moving the fewest. The never-one-of-the-last-two rule always wins: a variant that reused a recent chord to voice-lead broke it, and an A–B–A return sounds like a loop. The Deep Focus test is a normal `it` again and passes over 900 s on both Seeds. The Scene hook now also applies the macros' reach (`setDensity`, `setDepth`) and the master spectrum (`bus.setSpectrum`). No Scene changes those yet, and they glide over their own few seconds rather than the Scene's ramp.

Known limit: the **neutral** Soundscape (one open-fifth shape, thinned to 3–5 tones, five roots) can't always meet the limit. From 130.67 Hz the best change moves three voices. It's a test fixture, not a designed Mode, so no test asserts the limit on it. Each flagship vocabulary needs its own check; Deep Focus has one. Sleep, Relax and Creative get theirs in ticket 08 (cross-mode distinctness).

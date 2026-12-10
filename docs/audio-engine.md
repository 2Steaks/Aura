# The AURA audio engine

The engine is the heart of AURA: a self-contained module in `src/engine/` with no React and no DOM, driven through one facade (`createEngine`). The same code plays live in the browser and renders offline in the tests. This document is the entry point: it gives the shape and the key numbers, and points to where each part is specified in detail.

| Topic | Detail lives in |
| --- | --- |
| Module boundary, facade rules, signal path, gain staging, limiter, layer contract, randomness, the control clock | [architecture.md](./architecture.md), sections 2 and 4–8 |
| Every Layer, Parameter and macro, with ranges, smoothing and observed state | [audio-parameter-reference.md](./audio-parameter-reference.md) |
| The sound-design language shared by the Modes | [sound-design-language.md](./sound-design-language.md) |
| Each Mode's design | [modes/deep-focus.md](./modes/deep-focus.md), [relax.md](./modes/relax.md), [sleep.md](./modes/sleep.md) |
| How personalisation biases generation | [personalisation-model.md](./personalisation-model.md) |
| Measurements and findings, ticket by ticket | [development-status.md](./development-status.md) |
| Decisions | [adr/](./adr/) |

## Signal path

```
 five Layers, each a Bloom of voices
   atmospheric foundation · harmonic pad · deep drone / sub-bass · organic noise · environmental texture
        │ per-Layer macro gain → Layer level gain (cubic taper)
        ├──────────────► dry mix (fixed-order summing)
        └─ sends ──────► space stage: procedural-IR reverb + two cross-fed delays (own fade envelope)
                              │
 Nature bus (ADR 0021): up to four source Blooms ─► grid weights (equal power) ─► level (cubic taper)
                              │
 dry + wet + nature ─► master gain (+4 dB trim, + the Soundscape's own output trim)
           ─► sub-sonic high-pass (25 Hz, Butterworth)
           ─► guardrail low-pass (1.5 × the Soundscape's high-cut) ─► tilt shelf (2 kHz)
           ─► mono bass below 100 Hz (mid/side; side high-passed, 2 × Butterworth)
           ─► safety limiter (compressor, 20:1, −1 dBFS) ─► soft-clip backstop (tanh, 4× oversampled)
           ─► volume (cubic taper, after the limiter) ─► dispose gate ─► output
                                                                     └─► meter tap (one analyser per channel)
```

The whole path is described stage by stage in [architecture.md §5](./architecture.md#5-signal-path-and-master-output-stage).

**Nature** (`src/engine/nature/`, ADR 0021) sits beside the Layers rather than among them: the listener's blend of outdoor sounds, set with `setNature({ x, y, level })` or `null`. The grid's geometry and equal-power weights are in `grid.ts`; `sources.ts` decides what each source is: a synthesised Bloom, built only while it has weight, or the manifest player for its imported recording (ADR 0029). Each sits behind its own weight gain and the Mode's trim for it (`ModeDefinition.natureTrimDb`). Sounds made of many tiny events run in one AudioWorklet (`nature-processor.ts`): the drop field (`drop-field.ts`: the fire's crackle) and the cricket chorus (`crickets-generator.ts`), each with a looping-buffer fallback (`generated-source.ts`); rain, the brook, the leaves and the birds play recordings. Wind, waves, thunder and the fire's roar and hiss are native nodes over the noise generators, automated on the control clock (gust and flicker breakpoints, one scheduled gesture per wave and per roll of thunder). Nature has no reverb sends, sums in after the room, and passes through the wind-down and the master bus, so the Mode's guardrail darkens it in Sleep. Every source but Wind is calibrated to −22 LUFS at full weight and level (`nature.test.ts`); Wind sits about 3 dB lower by the owner's ear, so its constant bed stays behind the blend.

## Layers and the contract

Every Layer implements one contract (`src/engine/layers/layer.ts`): it connects through an engine-owned gain, declares typed Parameters with safe ranges and smoothing times, starts and stops with its own fade (a **Bloom**, `src/engine/layers/bloom.ts`), draws all randomness from its own labelled sub-stream, and schedules slow evolution through the control clock. Adding a Layer to the registry derives its `LayerId` and `ParameterId` types without touching the facade. See [architecture.md §6](./architecture.md#6-the-layer-contract).

## Movement and variation

- **Audio-rate modulation** (`src/engine/modulation/`): shared slow sources (two sine LFOs with 40–250 s periods, two smoothed-noise drifts, a brightness walk and a swell walk) routed to each Layer with its own depths and signs, so Layers breathe together without moving in lockstep.
- **Generative decisions** (`src/engine/director/`, `src/engine/conductor/`): chords chosen with weighted choice and a two-chord memory, at jittered intervals; texture events at irregular onsets with a minimum gap; and each Mode's **Scenes** (named states the conductor moves through slowly). All are scheduled 12 s ahead on the audio clock, from a seeded Random source, so the same Seed renders the same sound sample for sample, and a fresh Seed per session means it never opens the same way twice.
- **No audible loop**: checked by a repetition test over 3-minute renders (10 minutes, two Seeds, in `npm run audit`), `src/engine/modes/character.test.ts`.

## Gain staging and loudness

The limiter should almost never work: headroom comes from gain staging.

| Quantity | Value | Where |
| --- | --- | --- |
| Each Layer soloed, before the trim | about −21 to −27 dBFS peak | architecture §5.1 |
| Master trim | +4 dB (`MASTER_GAIN_DB`) | `master-bus.ts` |
| Loudness target | −20 LUFS integrated, ±1.5 LU (`LOUDNESS_TARGET_LUFS`, `LOUDNESS_TOLERANCE_LU`) | `src/engine/modes/loudness.ts` |
| Sleep | 2 LU below the others, by design | `MODE_LOUDNESS_OFFSET_LU` |
| Per-Mode output trims | Deep Focus +2.7, Relax +2.4, Sleep +2.8 dB | `src/engine/modes/catalogue.ts` |
| True peak at the defaults | below −5 dBFS | `ACCEPTANCE` |
| True peak anywhere in the controls' range | below −1 dBFS | `ACCEPTANCE` |
| Limiter engagement | under 5% of readings above 0.5 dB of reduction, anywhere in the range | `ACCEPTANCE` |
| Personalisation's reach | at most 3.5 LU quieter or 2.5 LU louder at the extreme profiles | `acceptance.test.ts` |

## Fades

Every change is a glide. The constants, with their curves, are tabled in [audio-parameter-reference.md, "Fades and glides"](./audio-parameter-reference.md#fades-and-glides-refinement-handoff-8-ticket-07). The main ones: play fades in over 3.5 s (`FADE_IN_SECONDS`), pause fades out over 2.5 s (`FADE_OUT_SECONDS`, 20 s in Sleep) and always reaches exact silence; a Mode change cross-fades over 14–20 s; macros glide over about 4 s; the Sleep wind-down takes 20% of the timer, 2–5 minutes, falling steadily to −60 dB.

## Each Mode's character and envelope

Every Mode has its own harmony, frequency profile, modulation, textures and variation ranges ([modes/](./modes/)), and an **acceptance profile** (`src/engine/modes/acceptance.ts`) that its sound must stay within at its defaults and anywhere the listener can take the controls. Shares are of total energy; presence is 2–5 kHz, high is above 4 kHz, low is 60–250 Hz, sub is below 60 Hz.

| Mode | Character | Loudness | Max presence share | Max high share | Max low share | Max sub : low-mid |
| --- | --- | --- | --- | --- | --- | --- |
| Deep Focus | Low drone under open fifths and fourths; restrained, even, slow | −20 LUFS | 3% | 5% | 92% | 0.5 |
| Relax | Rounded ninths and sixths in the low mids; long tails, breathing pace | −20 LUFS | 3% | 5% | 92% | 0.3 |
| Sleep | Quiet low pedal over soft noise, darkening as the night goes on | −22 LUFS | 1.5% | 3% | 95% | 0.5 |

Common to every Mode: sub below 60 Hz under 15% of the energy, infrasonic below 25 Hz under 0.5%, mono fold-down losing under 2 dB, inter-channel correlation above 0.3 at maximum movement, and the sub-bass centred (correlation above 0.95 below 60 Hz).

These bounds are machine checks, not a verdict on the sound. The baseline measurements show the low band holding 70–89% of the energy in every Mode. Whether to open that up is left to the critical listening pass, which has not been done yet (see the [development status](./development-status.md#milestone-m8-final-refinement-handoff-8)).

## Testing the engine

Tests render through the facade on an `OfflineAudioContext` in real Chromium and judge the samples with `src/testing/audio-assertions.ts`: peaks and true peak, RMS and loudness (LUFS), clicks, NaN/Inf/denormals, silence, spectral bands, repetition, stereo image and mono loss. Thresholds are named constants in that file. `npm run test:renders` saves every test render as a WAV, and `npm run audition` writes each Mode's audition renders and measurements, for listening.

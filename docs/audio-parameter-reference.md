# Audio parameter reference

Every control the engine exposes, and every field of a Soundscape configuration, with its range, default, unit, smoothing and audible effect. Values come from the code (`src/engine/layers/*.ts`, `src/engine/macros/macros.ts`, `src/engine/quality.ts`, `src/engine/soundscape/validate.ts`, `default-soundscape.ts`). If this page and the code disagree, the code is right and this page is out of date.

Conventions:

- **Out-of-range values are clamped, never thrown on.** NaN and ±Infinity are ignored at the facade. In a Soundscape, they fall back to the default.
- **Smoothing** is the time a change takes to get about 95% of the way (three time constants of an exponential glide). A glide to 0 ends in exact silence.
- **`level` units** go through a cubic taper: 1 is 0 dB, 0.9 is −2.7 dB, 0.5 is −18 dB, and 0 is silence.
- **Neutral** is the value the neutral default Soundscape starts at. Modes set their own values through their Soundscapes (sound design, `src/engine/modes/catalogue.ts`).

## 1. Facade

`createEngine(options)` returns the `Engine`. Everything below goes through it.

| Call | Takes | Effect |
| --- | --- | --- |
| `start()` | — | Fades in over 3.5 s. A start during a fade-out reverses the fade. |
| `stop()` | — | Fades out to exact silence over 2.5 s, then releases the sources. |
| `setMode(mode, presetId?)` | `deep-focus` · `creative` · `relax` · `sleep`; optional Preset id | Not playing: the next start sounds as an engine created in that Mode would. Playing: a transition over the longer of the two Modes' transition times (10 s without Mode definitions). See §5. |
| `setLayerLevel(layer, level)` | Layer id; 0–1 (`level`) | The Layer's level, smoothed over 0.3 s. |
| `setParameter(id, value)` | `<layer>.<parameter>`; see §2 | One Layer Parameter. |
| `setMacro(id, value)` | Macro id; 0–1, 0.5 neutral | One Macro, gliding over 4 s. See §3. |
| `setQualityTier(tier)` | `full` · `reduced` | How much the engine may spend. See §4. |
| `interrupt()` | — | The system cut the output (a call, another app, the device locking) and the context is suspended mid-sound: silences the output at that moment (inaudible, as nothing is sounding) and stops, so the next `start` fades in from silence rather than resuming at full level. The lifecycle calls it when it sees a playing context suspended. No-op when not playing. |
| `resetOverrides()` | — | Hands every Layer level and Parameter the listener set back to the design: each glides to what the current Soundscape and Scene ask for, and Scenes move them again. `setLayerLevel` and `setParameter` through the facade are the listener's overrides: they hold against the conductor's Scenes until this or the next `setMode`. In the snapshot as `overrides`. |
| `setVolume(volume)` | 0–1, default 1 | The listener's master volume (handoff 5): after the limiter and backstop, so it changes loudness only, never the sound's character or any guardrail. Cubic taper (0.5 ≈ −18 dB, 0.8 ≈ −6 dB, 0 silent). Glides with a 60 ms time constant while sounding; applies at once when nothing is. Clamped; non-finite ignored. In the snapshot as `volume`. |
| `getState()` | — | The snapshot (§6). |
| `getOutputLevel()` | — | Sample peak and RMS of the last 2048 output frames, in dBFS. |
| `dispose()` | — | Silences everything within 30 ms (a ramp, never a cut) and releases every node. |

Creation options:

- `context`: required.
- `random`: the Seed.
- `soundscapes`: one per Mode.
- `presets`, `modes`: sound design's Presets and Mode definitions.
- `qualityTier`: default `full`.
- `disableWorklets`: for tests.

## 2. Layer Parameters

Five Layers: `atmospheric-foundation`, `deep-drone`, `harmonic-pad`, `organic-noise`, `environmental-texture`. Each Layer's level is set with `setLayerLevel`: 0–1 (`level`), default 1, smoothed over 0.3 s.

The brightness macro adds an offset to every `brightness`. Movement (the macro) scales the modulation routes, not these Parameters (§3); the tonal Layers' own `movement` Parameters scale their routes at the design level, and their pairs' beat rate scales with movement too, never below 0.15× (ticket 13).

| Parameter | Unit | Range | Default | Neutral | Smoothing | Audible effect |
| --- | --- | --- | --- | --- | --- | --- |
| `atmospheric-foundation.brightness` | ratio | 0–1 | 0.4 | 0.4 | 2 s | The bed's low-pass, 180–2400 Hz, exponentially (capped at the high-cut). Darker or more open. |
| `atmospheric-foundation.movement` | ratio | 0–1 | 0.6 | 0.6 | 2 s | Depth of its slow drifts: 0 stills every route. The pairs' beat rate scales with movement, never below 0.15× its designed rate (Sleep's own), so a low setting can never slow it into a deep swell or make it louder (ticket 13). |
| `atmospheric-foundation.width` | ratio | 0–1 | 0.8 | 0.8 | 2 s | Stereo spread of the bed and its movement: 0 is mono. |
| `deep-drone.sub` | level | 0–1 | 0.75 | 0.75 | 1.5 s | The mono sub sine against the harmonic body. |
| `deep-drone.fifth` | level | 0–1 | 0.6 | 0.6 | 2 s | The fifth above the drone root: 0 leaves a bare root. |
| `deep-drone.brightness` | ratio | 0–1 | 0.55 | 0.55 | 2 s | The body's low-pass, 220–1400 Hz: how much of the bass carries on small speakers. |
| `deep-drone.movement` | ratio | 0–1 | 0.6 | 0.6 | 2 s | Depth of its small drift: 0 stills every route. The body pair's beat rate scales with movement, never below 0.15× its designed rate (Sleep's own), so a low setting is never louder (ticket 13). |
| `harmonic-pad.brightness` | ratio | 0–1 | 0.5 | 0.5 | 1.5 s | The pads' low-pass, 200–4000 Hz (capped at the high-cut). |
| `harmonic-pad.movement` | ratio | 0–1 | 0.6 | 0.6 | 2 s | Depth of level, pan, pitch and filter drift: 0 stills every route. Each voice's beat rate scales with movement, never below 0.15× its designed rate (Sleep's own), so a low setting can never slow it into a deep swell or make it louder (ticket 13). |
| `organic-noise.brightness` | ratio | 0–1 | 0.5 | 0.5 | 2 s | Moves every noise band together, ±1 octave at the ends. |
| `organic-noise.movement` | ratio | 0–1 | 0.6 | 0.6 | 2 s | Depth of the weather: swells, gusts and filter motion. 0 holds the noise steady. |
| `organic-noise.low` | ratio | 0–1 | 0.5 | 0.5 | 1 s | How much of the low (brown) band is in: 0.5 as designed, −18 dB at 0, +6 dB at 1 (Coloured noise's Colour field). |
| `environmental-texture.brightness` | ratio | 0–1 | 0.6 | 0.6 | 2 s | The events' guard low-pass, 1500–6000 Hz (capped at the high-cut). |
| `environmental-texture.width` | ratio | 0–1 | 0.8 | 0.8 | — | How far events spread across the image, from the next event on. |
| `<layer>.reverb-send` | level | 0–1 | 0.85 | 0.85; texture 0.95 | 0.5 s | How much of the Layer (after its level) goes to the reverb. |
| `<layer>.delay-send` | level | 0–1 | 0.45 | 0.45; texture 0.5 | 0.5 s | How much goes to the long, cross-fed delay. |

## 3. Macros

`setMacro(id, value)`: 0–1, 0.5 is the Soundscape exactly as designed, and every change glides over 4 s. Macros act on top of Layer levels and Parameters and never change them: the snapshot's `parameters` stay the values set. How far each macro reaches is Soundscape data (`macros`, §5.9), so each Mode narrows it.

| Macro | Moves | Neutral reach (at 0 → at 1) |
| --- | --- | --- |
| `intensity` | A gain after each Layer's level (pads, noise and texture fully; foundation and drone at 60%), and it leans density by half and brightness by 0.3 of their travel | −6 → +3 dB |
| `brightness` | An offset on every Layer's `brightness` | −0.3 → +0.3 |
| `movement` | The depth of every modulation route (the shared sources' output); the pairs' beating is untouched | ×0 → ×1.5 (never past 1.5× with the depth scale) |
| `density` | The director's chord density (offset), and the texture event rate (factor, never past 30 per minute) | −0.35 → +0.35; ×0.25 → ×2 |
| `space` | One gain on everything sent to the reverb and delay | −12 → +4 dB |
| `texture` | Noise and texture Layers by the reach; tonal Layers a third as far, the other way | −6 → +6 dB |

## 4. Quality tiers

`setQualityTier`, or `qualityTier` at creation.

| | `full` | `reduced` | Takes effect |
| --- | --- | --- | --- |
| Pad voices | 10 | 6 | Next chord change |
| Panners per pad voice | 2 (the pair a little either side) | 1 (the pair together) | Next new voice |
| Texture event rate | ×1 | ×0.5 | Next cue |
| Texture events at once (tonal) | 4 (2) | 2 (1) | Next cue |
| Room | Convolver, IR ≤ 5 s | Algorithmic room (feedback delay network in a worklet), the Soundscape's full decay; the convolver at ≤ 2.5 s where the worklet can't load | Next start after silence |

The algorithmic room ([ADR 0020](./adr/0020-algorithmic-room-for-the-reduced-tier.md)) is level-matched to the convolver (unit-energy impulse response per input channel) and has its L/R correlation (0.25). The snapshot's `reverb` says which room is built. Battery saver in the app selects `reduced`, and is on by default on phones and tablets.

## 5. Soundscape configuration

A `SoundscapeInput` is any subset of the fields below. `validateSoundscape` clamps every number into its engine-safe bound, orders every range, caps every list, and fills what's missing from the neutral default. Fields marked *next Bloom* are read when a Layer's Bloom starts, so they're heard from the next start, or during a transition (when the Layers cross-fade into new Blooms).

### 5.1 `harmony`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `rootsHz` | 1–12 roots, each 41.2–262 Hz | 98, 110, 116.54, 130.81 | The tonal root, chosen by the Seed. Every Layer plays in it. A live transition keeps the current root if it's offered, otherwise moves to the nearest pitch class. |
| `pitchSet` | 1–12 ratios, 1–1.999 | 1, 9/8, 4/3, 3/2, 5/3 | Where the progression may move the chord root. |
| `chordShapes` | 1–8 shapes; tones 1–8, ratio 1–8, weight 0–1; shape weight 0–1 | One open shape without a third: 1, 3/2, 2, 9/4, 3, 4 | The chords the pads voice, chosen by weight. |
| `voicingHz` | min 40–400, max 160–2000 Hz, spanning at least an octave | 80–640 | The register every pad tone is folded into. |
| `chordChangeSeconds` | 20–600 s | 45–120 | Seconds between chord changes (jittered; never two equal gaps running). The cross-fade is min(16 s, 0.75 × the shortest gap). |

### 5.2 `frequency`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `lowCutHz` | 25–200 Hz | 30 | The drone's high-pass. |
| `highCutHz` | 1500–12000 Hz | 6000 | Caps the Layers' brightest cutoffs (next Bloom), and sets the master guardrail low-pass at 1.5× (3–12 kHz; glides). |
| `tiltDbPerOctave` | −6 to 0 | −1.5 | A master high shelf at 2 kHz: 2 dB per dB/octave away from −1.5, capped −9 to +1.5 dB (glides). |

### 5.3 `modulation`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `rateScale` | 0.25–4 | 1 | Speed of every drift and LFO. |
| `depthScale` | 0–1.5 | 1 | Depth of every route (×, with the movement macro, ≤ 1.5 overall). |
| `stereoWidth` | 0–1 | 1 | Stereo width of every Layer and its movement (next Bloom). |

### 5.4 `texture`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `noiseColours.pink` · `brown` · `air` | 0–1 each | 0.5 · 0.3 · 0.2 | Which noise bands play (rain, wind, air) and how much (next Bloom). A colour's level is absolute, so Soundscapes must gain-match it (development status, ticket 09). |
| `events.glint` · `grain` · `resonance` | 0–1 each | 0.4 · 0.3 · 0.3 | Which texture events are cued, by weight. |
| `eventsPerMinute` | 0–30 | 2–6 | Event rate before the density macro and quality tier. |

### 5.5 `variation`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `brightness` | 0–1; change ≤ 0.5/min | 0.3–0.65, 0.1/min | Range and speed of the shared brightness walk. |
| `density` | 0–1; change ≤ 0.5/min | 0.45–0.85, 0.1/min | How many of a shape's tones sound (never fewer than 3). |
| `swellDb` | −12 to +3 dB; change ≤ 6 dB/min | −3 to +1.5, 1.5 dB/min | The shared level swell. |

### 5.6 `layers`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `levels` | 0–1 per Layer | All 1 | Starting Layer levels (glide over a transition). |
| `parameters` | Each Parameter's range (§2) | The defaults, with the sends as noted in §2 | Starting Parameter values. |

### 5.7 `space`

The room is rebuilt only in silence: a change waits for the next start.

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `reverbSeconds` | 0.5–12 s | 4.5 | The room's decay to −60 dB (the convolver's IR is at most 5 s; the reduced tier's algorithmic room takes the full decay, or the convolver at most 2.5 s without its worklet). |
| `reverbDampingHz` | 1000–10000 Hz | 4500 | The reverb return's low-pass: a darker or brighter tail. |
| `preDelaySeconds` | 0–0.12 s | 0.03 | Gap before the room answers. |
| `delaySeconds` | 0.25–2 s | 0.83 | The long delay's time (the right side at an unrelated ratio, both wandering slowly). |
| `delayFeedback` | 0–0.6 | 0.3 | How long the echoes carry on. Never self-oscillating. |

### 5.8 `output`

| Field | Bound | Neutral | Audible effect |
| --- | --- | --- | --- |
| `gainDb` | −6 to +6 dB | 0 | The Soundscape's output trim at the master gain, for levelling each Mode at the −20 LUFS target (glides). |

### 5.9 `macros` (each macro's reach)

Each is `{ min, max }`: the effect at macro 0 and at macro 1.

| Field | Bound at 0 / at 1 | Neutral |
| --- | --- | --- |
| `intensityDb` | −12–0 / 0–4 dB | −6 / +3 |
| `brightness` | −0.5–0 / 0–0.5 | −0.3 / +0.3 |
| `movement` | 0–1 / 1–1.5 | 0 / 1.5 |
| `density` | −0.5–0 / 0–0.5 | −0.35 / +0.35 |
| `eventRate` | 0.1–1 / 1–3 | 0.25 / 2 |
| `spaceDb` | −24–0 / 0–6 dB | −12 / +4 |
| `textureDb` | −12–0 / 0–9 dB | −6 / +6 |

## 6. Snapshot (`getState()`)

| Field | Meaning |
| --- | --- |
| `playing`, `worklets` | Playing state; `active` (AudioWorklet noise) or `fallback`. |
| `seed`, `mode`, `preset`, `scene` | Identity of what plays (the scene comes from the conductor, sound design). |
| `soundscape` | The validated Soundscape the Layers read. |
| `layerLevels`, `parameters`, `macros`, `qualityTier` | Targets as clamped, not mid-glide values. |
| `harmony` | The root, and the chord the pads play or are moving into. |
| `movement` | Slow phase, brightness walk and swell, for the visualisation. |
| `activity` | How much each Layer sounds, 0–1. |
| `events` | Texture events sounding, waiting, and the nodes they hold. |
| `transition` | `{ startsAt, endsAt, progress }` during a Mode change while playing, otherwise null. |

## 7. Fixed engine values (not controls)

| Value | Setting | Where |
| --- | --- | --- |
| Ceiling | −1 dBFS sample peak (limiter at −1.5, soft-clip backstop) | `master-bus.ts` |
| Master trim | +4 dB (`MASTER_GAIN_DB`) | `master-bus.ts` |
| Sub-sonic high-pass | 25 Hz Butterworth | `master-bus.ts` |
| Fade-in, fade-out, dispose | 3.5 s, 2.5 s, 30 ms | `fade-envelope.ts`, `master-bus.ts` |
| Filter Q caps | Low- and high-pass Butterworth; band-pass Q ≤ 1 | `params/filter-limits.ts` |
| Budgets | 32 sounding oscillators (42 during a transition), 16 LFOs, 1 convolver, 275-node sanity cap | `docs/architecture.md` §11 |

## Observed state (QA, handoff 7)

`getState().observed` is read from the graph, not the settings: `limiterReductionDb` (the safety limiter's gain reduction now, dB; 0 at normal levels, by design), `volume` (the volume gain now, back through the taper) and `layerLevels` (each Layer's level gain now, back through the taper). Mid-glide they sit between the old value and the target. `events.nodes` counts the texture-event nodes alive; it returns to its baseline after a stop.

## Mono bass (refinement, handoff 8)

The master bus centres everything below `MONO_BASS_HZ` (100 Hz): after the tilt shelf, the signal is split into mid and side, the side is high-passed (two Butterworth sections, 24 dB/octave), and the two are recombined. Above 100 Hz the stereo image is untouched. It is linear and sits before the limiter.

## Fades and glides (refinement, handoff 8, ticket 07)

Every change the listener makes is a glide. The design constants, in one place:

| What | Length | Curve | Constant |
| --- | --- | --- | --- |
| Play (fade-in) | 3.5 s | equal-power rise on the output envelope | `FADE_IN_SECONDS` |
| Pause, stop (default) | 2.5 s | linear fall at the Layers, the output gate closing in the last 10 ms | `FADE_OUT_SECONDS` |
| Stop in Sleep | 20 s | as above | Sleep's `stopFadeSeconds` |
| Stop, allowed range | 2.5–120 s | — | `STOP_FADE_SECONDS` |
| Mode change | 14–20 s (the longer of the two Modes': Deep Focus 16, Relax 18, Sleep 20) | equal-power cross-fade of Blooms; levels, Parameters and spectrum glide exponentially | `transitionSeconds` |
| Macros (intensity, texture, movement…) | about 4 s | exponential approach | `MACRO.smoothingSeconds` |
| Layer levels, Parameters | each Parameter's own (0.5–2 s) | exponential approach | `smoothingSeconds` per definition |
| Volume | 60 ms time constant | exponential approach | `VOLUME_SMOOTHING_SECONDS` |
| Sleep wind-down | 20% of the timer, 2–5 min (or the listener's choice in that range) | level linear in dB to −60, top end closing, movement slowing | `WIND_DOWN_SHARE`, `MIN_`/`MAX_WIND_DOWN_SECONDS` |
| Recovery from a cancelled wind-down | up to 80 s (0.75 dB/s) | — | `RECOVERY_SECONDS` |
| Resume after an interruption | as play | from silence | `engine.interrupt()` |

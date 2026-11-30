# Sleep: mode design sheet

Character: **minimal, deep, low-stimulation, gradually evolving, suitable for extended
playback**. Sleep is the quietest mode: sparse pitched material over a soft low noise bed, the
slowest movement, the darkest top end, and a top end that keeps closing as the session goes on.

This sheet is a starting design, refined by listening (ticket 12). Numbers are design targets;
tests use looser bounds. See the shared language in
[`../sound-design-language.md`](../sound-design-language.md).

## Why this mode exists

Sleep has to be safe to leave running for hours and dull enough to fade behind the listener
without becoming lifeless. Its identity is subtraction: fewer pitches, fewer textures, slower
changes and less top end than any other mode. It is drone-led with a soft noise bed, and its
harmony barely moves. The sleep timer and wind-down are part of the mode's product behaviour,
not an add-on.

## Harmonic vocabulary

- **Roots**: C2 65.41 Hz, D2 73.42 Hz, E2 82.41 Hz, F2 87.31 Hz. Very low, but the drone is an
  octave below (32.7–43.7 Hz), which keeps it pitch rather than inaudible pressure; the body
  harmonics carry it on small speakers.
- **Pitch set** (within one octave): 1/1, 3/2. Root and fifth only. The octave is available as a
  doubling, not as a moving pitch.
- **Chord shapes**:
  - *Root–fifth–octave* (weight 0.70): 1/1 (0.85), 3/2 (0.60), 2/1 (0.50), 3/1 (0.20).
  - *Low fifth* (weight 0.30): 1/1 (0.85), 3/2 (0.55), 2/1 (0.45).
- **Voicing register**: 45–350 Hz. Nothing above the low-mid; upper tone weights are low.
- **Chord changes**: 90–180 s. The slowest of the four modes. Often a change is just the fifth
  and octave trading level, not a new pitch.

## Frequency profile

The darkest mode, with no aggressive sub-bass despite the low register.

| Measure                         | Design target          |
| ------------------------------- | ---------------------- |
| Low band (30–250 Hz) share      | 65–80%                 |
| Low-mid (250–800 Hz) share      | 15–25%                 |
| Mid (800 Hz–4 kHz) share        | 2–5%                   |
| High band (>4 kHz) share        | ≤ 1%                   |
| Spectral centroid               | 90–180 Hz              |
| High-cut filter                 | 2.5–3.5 kHz            |
| Low-cut filter                  | 25–30 Hz               |
| Spectral tilt                   | about −3.0 dB/octave   |
| 30–60 Hz share                  | ≤ 12%                  |
| Integrated loudness             | −20 LUFS ±1.5 (test)   |

The 25 Hz master high-pass and the mode's low-cut keep the bottom from becoming pressure. A
phone speaker should still convey the mode through its low-mid harmonics.

**First balance pass, measured (seed 1, three minutes, after the start fade):** sub (20–60 Hz)
18.3%, low (60–250 Hz) 65.8%, low-mid (250–800 Hz) 14.9%, mid (800 Hz–4 kHz) 0.94%, high
(> 4 kHz) 0.002%; centroid 157 Hz; measured tilt about −11.6 dB/octave; integrated loudness
−27.8 LUFS. The centroid and darkness are in character, and the mode is the darkest of the
four. The 30–60 Hz share is above the 12% starting target despite lowering the drone's sub
parameter; whether it is pressure or a warm floor is a listening question. Low-mid and mid are
at or below the low end of their targets. Both are recorded for the ear (ticket 12), not
papered over.

**Correction, 2026-11-28: the sub figure was a measurement artifact.** The band checks used
12 Hz FFT bins, so a 65.4 Hz fundamental (Sleep's lowest root) landed largely in the 58.6 Hz bin
and counted as sub. With 2.9 Hz bins, seeds 1–3: below 60 Hz 0.4–0.6%, below 50 Hz under 0.5%,
within the ≤ 12% cap. The drone's sub sine is nearly inaudible at `sub` 0.4. The real open
questions are the other way round: low-mid 10–17% (target 15–25%) and mid about 0.6%
(target 2–5%) are thin.

## Modulation

The slowest and shallowest modulation of the four modes, and it slows further across the
session.

- Modulation rate scale: 0.35–0.45; drifts towards 0.30 over ~90 minutes.
- Modulation depth scale: 0.30–0.40; drifts towards 0.25 over the session.
- Stereo width: 0.55: narrow, centred, mono-safe.
- Pad `movement` Parameter: 0.10–0.20.
- Filter movement: one slow arc per 90–180 s.
- Swell: at most 0.8 dB peak-to-peak, over 60–150 s.

## Textures

A soft low noise bed only. No events.

- Noise colours: brown 0.70, pink 0.25, air 0.05. The air weight is a faint softness, not a
  hiss.
- Texture events: all weights 0; events per minute {0, 0}.
- The bed is filtered below the mode's high-cut and sits behind the drone.

## Movement and scene evolution

Four scenes, the smallest set that can avoid a short cycle while excluding the last two:

1. **Low pedal** — drone and foundation at their fullest, pad root + fifth.
2. **Soft octave** — the octave rises slightly; everything else holds.
3. **Night air** — noise bed up ~1 dB, brightness target at its minimum, pad almost gone.
4. **Low tide** — the pad comes back a little, the noise recedes; the darkest sustained state.

- Dwell time: 240–600 s.
- Scene ramps: 45–90 s.
- Maximum change rate: brightness 0.03/min; density 0.03/min; swell 0.5 dB/min.
- Variation ranges: brightness 0.12–0.30; density 0.20–0.40; swell −2.0 to +0.8 dB.
- Session curve: over 90 minutes the brightness target falls by 0.08 and the high-cut target
  falls from 3.5 kHz to 2.2 kHz, without a step.

## Layer emphasis

Drone-led, with the noise bed as the second presence; pads are sparse and low.

| Layer                | Nominal level (0–1) | Role                              |
| -------------------- | ------------------- | --------------------------------- |
| Deep drone/sub-bass  | 1.00                | Root pedal and body               |
| Organic noise        | 0.95                | Soft low bed                      |
| Atmospheric foundation | 0.85              | Octave and fifth support          |
| Harmonic pad         | 0.75                | Sparse, low colour                |
| Environmental texture| 0.50 (no events)    | Reserved; effectively silent      |

## Space

The longest and darkest room: enveloping, but with no bright tail to draw attention.

- Reverb RT60: 8.0 s; damping 2.5 kHz; pre-delay 70 ms.
- Delay: 1.3 s, feedback 0.15, heavily filtered; almost inaudible, used only on the pad.
- Drone reverb send 0.70, delay 0.15; pad reverb 0.90, delay 0.25; noise reverb 0.60.

## Sleep behaviour

- **Top-end darkening**: high-cut 3.5 kHz → 2.2 kHz and brightness target −0.08 over about
  90 minutes; rate slow enough to be inaudible as it happens.
- **Sleep timer**: 15, 30, 45, 60 or 90 minutes, set through the facade on the audio clock.
- **Wind-down**: 20% of the timer, clamped to 2–5 minutes, or the listener's chosen length from Settings (2, 3, 4 or 5 minutes; default 3) within the same clamp (`setSleepTimer(seconds, windDownSeconds)`, handoff 5). Level ramps to silence while the
  high-cut lowers to about 1.5 kHz and modulation slows to about 40% of its rate. It reaches
  true silence, then the engine stops.
- **Cancelling or extending** mid-wind-down recovers smoothly: the wind-down reverses from its
  current state, never jumps.
- **Long fade on stop**: Sleep defaults to a 20 s fade-out when stop is pressed.

Background and screen-locked playback cannot be guaranteed by browsers (iOS Safari in
particular); this is a documented limitation owned by handoff 6 and is not promised here.

## Controls (design intent)

- **Intensity**: upward adds a little octave and noise presence, not brightness; at 1 density
  reaches 0.40 and the pad returns to about 0.50. Never raises the high-cut.
- **Movement**: scales rate/depth ×0.5–×1.2 and moves stereo width between 0.45 and 0.8. At 0 the mode is
  almost completely still; even at 1 it stays the calmest mode.
- **Texture**: at 1 the noise bed rises ~2 dB and the pad drops ~1 dB; events stay off. At 0 the
  mode is drone and foundation alone.

## Transition behaviour

- Transition into Sleep: 20 s, the slowest.
- From Creative: the largest change in the product. Brightness closes from 7–8 kHz to
  2.5–3.5 kHz, events drop to zero, the root falls, and the image narrows. The transition must
  feel like a dimming room, not like a filter closing.
- From Deep Focus: a small change; keep the low end from building up when both drones overlap.

## What to listen for

- Does the low end read as a warm floor or as pressure on headphones?
- On a phone speaker, is the mode audible at all, or does it disappear below the speaker's
  range?
- Does the noise bed read as soft air or as a hiss at low volume?
- Is the 90-minute darkening perceptible if you listen across it? It should not be.
- Does the wind-down feel like the sound receding, or like a fade-out imposed on it?
- Does anything in the mode pull attention back at 3 a.m.?

## Open questions for the listening pass

- The pad at 0.40 may be inaudible; if the mode becomes pure drone and noise, decide whether
  that is the intended minimalism or too empty.
- The 45–350 Hz voicing may put too much energy in the 100–250 Hz band; watch the low-mid.
- The 8 s reverb may blur the already sparse harmony into undifferentiated wash.
- The 20% wind-down may be too short for a 15-minute timer; consider a 3-minute floor instead
  of 2.

## Tuned values (2026-11-28)

What the flagship Preset (`src/engine/modes/catalogue.ts`) actually ships with after the sound
design phase's measurements. The numbers above are the design targets these were tuned from.
**None of this has been checked by ear yet**; ticket 12's listening pass may change any of it.

- **Loudness:** output trim +4.8 dB, measured −20.0 / −20.0 / −19.5 LUFS on seeds 1–3 (target −20 ±1.5).
  Peaks −7 to −10 dBFS; the limiter is idle.
- **Centroid:** 140 Hz (seed 1, three minutes). The engine's materials are darker than the
  design ranges above (audio-engine ticket 12), so the brightness order between Modes is what's
  held, not the absolute range.
- **Brightness variation:** 0.12–0.30.
- **Transitions:** 20 s into this Mode; a transition lasts the longer of the two Modes'.
- **Scenes:** dwell 240–600 s, ramp 45–90 s. A transition's conductor waits for the
  transition to end. Each chord change moves at most two voices.
- **Listener macros, reach at 0 and 1:** intensity −6 to +2 dB; brightness −0.2 to +0.05; movement ×0.25–1.2; density −0.2 to +0.1; no event-rate reach (no events); space −12 to +2 dB; texture −9 to +2.5 dB.
- **Personalisation caps, less/more in macro units:** intensity 0.25/0.1; movement 0.25/0.05; brightness 0.2/0.05; density 0.2/0.1.
- **Noise bed:** `organic-noise` 0.87 (Scenes 0.90 and 0.84), about 1.5 dB under the drone.
- **Stop fade:** 20 s by default.
- **Sleep timer:** wind-down 20% of the timer, clamped to 2–5 minutes. Level linear in dB to −60, high-cut to 1.5 kHz, modulation to 40%, then silence and stop. Cancel or extend recovers at 0.75 dB a second.
- **Session curve:** declared (high-cut 3.5 → 2.2 kHz over 90 minutes) but **not yet implemented**.
- **Nature (ADR 0019):** birds −6 dB, thunder −6 dB, branches −3 dB, bonfire −3 dB, crickets −3 dB from their design (`natureTrimDb`), so nothing in the blend could wake. Level only. Nature also passes through the darker guardrail and the wind-down.

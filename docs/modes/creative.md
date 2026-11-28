# Creative: mode design sheet

Character: **expansive, atmospheric, harmonically varied, organic, exploratory**. The brightest
and most alive of the four modes, but still slow and unrushed: expansion comes from colour,
space and texture, not from speed or volume.

This sheet is a starting design, refined by listening (ticket 12). Numbers are design targets;
tests use looser bounds. See the shared language in
[`../sound-design-language.md`](../sound-design-language.md).

## Why this mode exists

Creative is the mode that opens the window. Where Deep Focus narrows the harmonic frame, this
one widens it: seconds, sixths, ninths and a harmonic seventh, more chord movement, two or
three textures rotating in and out, and the widest stereo image. The risk is busy-ness, so
every increase in colour is paid for with a longer room, softer attacks and no rhythmic
material. It should feel like a large space with something slowly happening in it, not like a
busy arrangement.

## Harmonic vocabulary

- **Roots**: E2 82.41 Hz, G2 98 Hz, A2 110 Hz, C3 130.81 Hz, D3 146.83 Hz. A higher, more
  open register than Deep Focus.
- **Pitch set** (within one octave): 1/1, 9/8, 5/4, 4/3, 3/2, 5/3, 7/4, 15/8. Eight tones; the
  widest palette of the four. The 7/4 and 15/8 are colours, not resting places.
- **Chord shapes**:
  - *Add-nine* (weight 0.35): 1/1 (0.70), 5/4 (0.55), 3/2 (0.60), 9/4 (0.35).
  - *Six-nine* (weight 0.25): 1/1 (0.70), 3/2 (0.55), 5/3 (0.45), 9/4 (0.30).
  - *Wide suspended* (weight 0.20): 1/1 (0.75), 9/8 (0.35), 3/2 (0.60), 2/1 (0.55).
  - *Harmonic seventh* (weight 0.20): 1/1 (0.70), 5/4 (0.50), 3/2 (0.55), 7/4 (0.30).
- **Voicing register**: 90–900 Hz. Wide spacing; no low mud.
- **Chord changes**: 30–75 s, jittered. More frequent than Deep Focus but still too slow to
  follow as a progression.

## Frequency profile

The brightest mode, with real air but a soft top. Creative's brightness comes from upper
harmonics and texture, not from high-frequency hiss.

| Measure                         | Design target          |
| ------------------------------- | ---------------------- |
| Low band (30–250 Hz) share      | 32–45%                 |
| Low-mid (250–800 Hz) share      | 35–45%                 |
| Mid (800 Hz–4 kHz) share        | 12–20%                 |
| High band (>4 kHz) share        | ≤ 7%                   |
| Spectral centroid               | 450–850 Hz             |
| High-cut filter                 | 7–8 kHz                |
| Low-cut filter                  | 30–40 Hz               |
| Spectral tilt                   | about −1.2 dB/octave   |
| Integrated loudness             | −20 LUFS ±1.5 (test)   |

**First balance pass, measured (seed 1, three minutes, after the start fade):** sub (20–60 Hz)
0.12%, low (60–250 Hz) 47.9%, low-mid (250–800 Hz) 42.3%, mid (800 Hz–4 kHz) 9.6%, high
(> 4 kHz) 0.071%; centroid 394 Hz; measured tilt about −8.5 dB/octave; integrated loudness
−27.0 LUFS. It is measurably the brightest mode, but darker in absolute terms than the starting
targets. Raising the layer brightness parameters by about 0.1 moved the centroid only ~15 Hz,
so the ceiling is the engine's harmonic and noise design, not the preset alone. Whether it needs
more air is a listening question (ticket 12).

## Modulation

The richest modulation of the four modes: a wide but slow-moving image, more filter movement,
and slightly faster LFO rates. Still no tremolo, no vibrato and no rhythmic movement.

- Modulation rate scale: 1.15–1.35.
- Modulation depth scale: 1.05–1.20.
- Stereo width: 1.00 (the engine's widest setting); the widest mode.
- Pad `movement` Parameter: 0.65–0.80.
- Filter movement: one slow arc per 30–75 s, within the brightness range.
- Pan movement no faster than one cycle per 30 s.

## Textures

Two or three textures rotate in and out; this is the mode where texture events are most
present, though still sparse.

- Noise colours: pink 0.45, brown 0.15, air 0.40. Airier than Deep Focus.
- Texture events: glint 0.50, grain 0.70, resonance 0.35; 1.5–4.5 events per minute.
- Events are convolved with the room and panned wide; no event repeats at a fixed interval.
- Scene-level texture mix changes make a texture recede and another arrive over tens of seconds,
  never as a switch.

## Movement and scene evolution

Five scenes, still close neighbours:

1. **Open sky** — wide add-nine voicing, air noise up, widest image.
2. **Six-nine** — sixth and ninth colour; pads brighter by ~0.08.
3. **Grain drift** — grain events up, resonance down, noise bed slightly lower.
4. **Harmonic seventh** — the smoky colour enters; air noise down, room longer.
5. **Deep space** — reverb send up, pad level down ~1 dB, texture sparse.

- Dwell time: 60–180 s, the shortest of the four modes.
- Scene ramps: 20–45 s.
- Maximum change rate: brightness 0.12/min; density 0.12/min; swell 1.5 dB/min.
- Variation ranges: brightness 0.42–0.72; density 0.55–0.85; swell −3.0 to +2.0 dB.

## Layer emphasis

Pads and texture lead; the drone is a floor, not the subject.

| Layer                | Nominal level (0–1) | Role                              |
| -------------------- | ------------------- | --------------------------------- |
| Harmonic pad         | 1.00                | The harmonic colour               |
| Environmental texture| 0.95                | Glints, grains, distant resonance |
| Atmospheric foundation | 0.90              | Body under the pads               |
| Organic noise        | 0.90                | Air and movement                  |
| Deep drone/sub-bass  | 0.80                | The floor                         |

## Space

Long and open, with a brighter tail than the other modes.

- Reverb RT60: 6.0 s; damping 5.5 kHz; pre-delay 50 ms.
- Delay: 0.77 s, feedback 0.35, filtered; used on glints and grains, never dense enough to
  become a rhythm.
- Pad reverb send 0.85, delay send 0.45; texture reverb 0.95, delay 0.55.

## Controls (design intent)

- **Intensity**: raises density and event rate towards the top of the range, adds ~2 dB to pads
  and texture. The high band must stay under target even at 1.
- **Movement**: scales rate/depth ×0.5–×1.3 and moves stereo width between 0.7 and 1.0. At 0 the mode becomes
  a still, wide chord wash; at 1 it is as mobile as Creative ever gets.
- **Texture**: at 1 the pad drops ~3 dB and events/noise rise ~3 dB; events may become
  frequent but never faster than 6/min. At 0 the mode is almost entirely pitched.

## Transition behaviour

- Transition into Creative: 14 s, the quickest, because the mode is already the most open.
- From Deep Focus: the fifth-based voicing opens into sixths and ninths through voice-leading;
  the room lengthens and the noise bed brightens.
- From Sleep: the largest change. The low pedal lifts into a higher root, the top opens from
  2.5–3.5 kHz to 7–8 kHz, and event density arrives from zero. If any transition can sound
  like an event, it is this one; test it carefully.

## What to listen for

- Does the wider harmony ever become cloying or "sweet" over half an hour?
- Are the texture events localisable? They should suggest space, not point at a speaker.
- Does the mode still feel calm at intensity 1 and movement 1?
- On a phone speaker, does the wide image collapse into a thin midrange?
- Does the harmonic seventh read as colour, or as out-of-tune?

## Open questions for the listening pass

- 15/8 may be too bright for a long listen; it is the first candidate to remove.
- The event range 1.5–4.5/min may be too busy; the top of the range may exist only for the
  intensity macro.
- The air noise weight (0.40) may hiss on bright headphones; check against the high-band
  target.
- The shortest dwell (60 s) may still be too frequent; compare with Relax at 120 s.

## Tuned values (2026-11-28)

What the flagship Preset (`src/engine/modes/catalogue.ts`) actually ships with after the sound
design phase's measurements. The numbers above are the design targets these were tuned from.
**None of this has been checked by ear yet**; ticket 12's listening pass may change any of it.

- **Loudness:** output trim +2.7 dB, measured −20.0 / −20.6 / −20.3 LUFS on seeds 1–3 (target −20 ±1.5).
  Peaks −7 to −10 dBFS; the limiter is idle.
- **Centroid:** 349 Hz (seed 1, three minutes). The engine's materials are darker than the
  design ranges above (audio-engine ticket 12), so the brightness order between Modes is what's
  held, not the absolute range.
- **Brightness variation:** 0.42–0.72.
- **Transitions:** 14 s into this Mode; a transition lasts the longer of the two Modes'.
- **Scenes:** dwell 60–180 s, ramp 20–45 s. A transition's conductor waits for the
  transition to end. Each chord change moves at most two voices.
- **Listener macros, reach at 0 and 1:** intensity −6 to +3 dB; brightness ±0.3; movement ×0.15–1.3; density ±0.35; event rate ×0.5–1.33 (never past 6/min); space −12 to +4 dB; texture −9 to +4.5 dB.
- **Personalisation caps, less/more in macro units:** intensity 0.25/0.25; movement 0.25/0.25; brightness 0.25/0.25; density 0.25/0.3.

# Relax: mode design sheet

Character: **warm, soft, spacious, gentle, slowly evolving**. Relax is the mode of rounded
low-mids, gentle tops and long tails: it should feel like a warm room rather than a wide
landscape.

This sheet is a starting design, refined by listening (ticket 12). Numbers are design targets;
tests use looser bounds. See the shared language in
[`../sound-design-language.md`](../sound-design-language.md).

## Why this mode exists

Deep Focus is restrained and Creative is open; Relax is *warm*. Its identity comes from
thirds, sixths and added ninths in the low-mid register, a long soft room, and breathing
movement that never hurries. It is led by pads and foundation rather than the drone, so the
sound sits closer to the listener even while the reverb is long. Nothing in it should startle,
including scene changes.

## Harmonic vocabulary

- **Roots**: D2 73.42 Hz, E2 82.41 Hz, F2 87.31 Hz, G2 98 Hz, A2 110 Hz. Low-mid, not deep
  sub-bass.
- **Pitch set** (within one octave): 1/1, 9/8, 5/4, 3/2, 5/3. Warm and consonant: the major
  third and sixth carry the colour, the ninth softens the top. No harmonic seventh, no major
  seventh.
- **Chord shapes**:
  - *Add-nine* (weight 0.40): 1/1 (0.75), 5/4 (0.55), 3/2 (0.60), 9/4 (0.30).
  - *Major sixth* (weight 0.35): 1/1 (0.75), 5/4 (0.55), 3/2 (0.55), 5/3 (0.40).
  - *Warm open* (weight 0.25): 1/1 (0.80), 3/2 (0.60), 2/1 (0.50), 9/4 (0.25).
- **Voicing register**: 65–700 Hz. The warm register; upper tones stay soft.
- **Chord changes**: 50–120 s. Slower than Creative, a little faster than Sleep.

## Frequency profile

Warm in the low-mids with gentle tops; the "body" band is stronger than in any other mode.

| Measure                         | Design target          |
| ------------------------------- | ---------------------- |
| Low band (30–250 Hz) share      | 40–55%                 |
| Low-mid (250–800 Hz) share      | 35–48%                 |
| Mid (800 Hz–4 kHz) share        | 6–12%                  |
| High band (>4 kHz) share        | ≤ 3%                   |
| Spectral centroid               | 220–420 Hz             |
| High-cut filter                 | 4.5–5.5 kHz            |
| Low-cut filter                  | 30–40 Hz               |
| Spectral tilt                   | about −2.0 dB/octave   |
| Integrated loudness             | −20 LUFS ±1.5 (test)   |

**First balance pass, measured (seed 1, three minutes, after the start fade):** sub (20–60 Hz)
1.8%, low (60–250 Hz) 66.4%, low-mid (250–800 Hz) 30.5%, mid (800 Hz–4 kHz) 1.3%, high (> 4 kHz)
0.016%; centroid 246 Hz; measured tilt about −10.1 dB/octave; integrated loudness −26.5 LUFS.
The mode is warmer and lower than the starting targets: the low band is above its range and the
mid below. The centroid and the gentle top are in character. Whether the extra low-mid weight is
warmth or mud is a listening question (ticket 12).

## Modulation

Slow breathing, deeper than Deep Focus but much gentler than Creative. The swell is the
signature: long, smooth, and never periodic.

- Modulation rate scale: 0.65–0.80.
- Modulation depth scale: 0.75–0.90.
- Stereo width: 0.95: present, but not dramatic.
- Pad `movement` Parameter: 0.40–0.55.
- Filter movement: one slow arc per 45–90 s.
- Swell: 0.5–1.0 dB peak-to-peak over 40–90 s, varied; never a regular pulse.

## Textures

Soft and airy, but sparser than Creative.

- Noise colours: pink 0.40, brown 0.25, air 0.35.
- Texture events: glint 0.25, grain 0.50, resonance 0.15; 0.8–2.5 events per minute.
- Events are quiet, soft-attacked and set far back; grains should feel like air moving, not
  like particles.
- No resonance event in the low-mid band where it would thicken the warmth into mud.

## Movement and scene evolution

Four scenes:

1. **Warm ninth** — add-nine voicing in the low-mid; pads at their fullest.
2. **Major sixth** — the sixth rises; brightness opens by ~0.05.
3. **Soft breath** — swell and air noise up ~1 dB; filter slightly closed.
4. **Long room** — reverb send up, pad level down ~0.5 dB, scene stretched.

- Dwell time: 120–300 s.
- Scene ramps: 30–60 s, the longest ramps of the four modes.
- Maximum change rate: brightness 0.06/min; density 0.06/min; swell 1.0 dB/min.
- Variation ranges: brightness 0.28–0.55; density 0.40–0.65; swell −3.0 to +1.5 dB.

## Layer emphasis

Pads and foundation lead; the drone supports rather than leads.

| Layer                | Nominal level (0–1) | Role                              |
| -------------------- | ------------------- | --------------------------------- |
| Harmonic pad         | 1.00                | Warm harmonic body                |
| Atmospheric foundation | 0.95              | Low-mid support                   |
| Deep drone/sub-bass  | 0.90                | Floor, not subject                |
| Organic noise        | 0.85                | Soft air                          |
| Environmental texture| 0.85                | Sparse, distant events            |

## Space

The longest soft room after Sleep: long tails, gentle damping, a sense of enclosure.

- Reverb RT60: 7.5 s; damping 4.0 kHz; pre-delay 60 ms.
- Delay: 0.95 s, feedback 0.25, filtered; barely audible, used mostly on the pad.
- Pad reverb send 0.90, delay send 0.40; foundation reverb 0.80; texture reverb 0.95.

## Controls (design intent)

- **Intensity**: adds body rather than brightness; at 1 the low-mid rises ~2 dB and density
  reaches 0.65. Does not raise the high-cut.
- **Movement**: scales rate/depth ×0.5–×1.3 and moves stereo width between 0.7 and 1.0. At 0 the breathing
  stops but the room and harmony remain.
- **Texture**: at 1 the noise bed rises ~3 dB and the pad drops ~2 dB; events become slightly
  more frequent, never above 3/min. At 0 the mode is almost pure pad and foundation.

## Transition behaviour

- Transition into Relax: 18 s, slow.
- From Creative: the palette narrows to warm thirds and sixths; the top closes gently from
  7–8 kHz to 4.5–5.5 kHz; the room lengthens.
- From Sleep: the low pedal rises into the low-mid; density and brightness increase; the event
  layer arrives quietly. Watch for a momentary low-mid build-up during the overlap.

## What to listen for

- Does the low-mid warmth turn muddy after 20 minutes, especially on headphones?
- Is the swell perceptible as movement, or does it read as a volume fluctuation?
- Do the long reverb tails blur the harmony into a wash at any point?
- On a phone speaker, does the warmth survive or collapse into a boxy midrange?
- Is any texture event localisable? They should be part of the room.

## Open questions for the listening pass

- The reverb at 7.5 s may be too long for a mode that is otherwise close; compare with Sleep's
  8 s, where the sparse material carries it.
- The major sixth may make the mode too sweet; if so, reduce its weight or remove 5/3.
- The foundation at 0.90 may thicken the low-mid too much; watch the 250–800 Hz share.
- Scene ramps of 30–60 s may be longer than needed to feel smooth; check whether the change
  ever becomes perceptible as a slow fade.

## Tuned values (2026-11-28)

What the flagship Preset (`src/engine/modes/catalogue.ts`) actually ships with after the sound
design phase's measurements. The numbers above are the design targets these were tuned from.
**None of this has been checked by ear yet**; ticket 12's listening pass may change any of it.

- **Loudness:** output trim +2.4 dB, measured −20.0 / −20.6 / −19.2 LUFS on seeds 1–3 (target −20 ±1.5).
  Peaks −7 to −10 dBFS; the limiter is idle.
- **Centroid:** 257 Hz (seed 1, three minutes). The engine's materials are darker than the
  design ranges above (audio-engine ticket 12), so the brightness order between Modes is what's
  held, not the absolute range.
- **Brightness variation:** 0.28–0.55.
- **Transitions:** 18 s into this Mode; a transition lasts the longer of the two Modes'.
- **Scenes:** dwell 120–300 s, ramp 30–60 s. A transition's conductor waits for the
  transition to end. Each chord change moves at most two voices.
- **Listener macros, reach at 0 and 1:** intensity −6 to +3 dB; brightness −0.25 to +0.1; movement ×0.25–1.3; density −0.25 to +0.15; event rate ×0.5–1.2 (never past 3/min); space −12 to +4 dB; texture −9 to +5 dB.
- **Personalisation caps, less/more in macro units:** intensity 0.25/0.25; movement 0.25/0.25; brightness 0.25/0.15; density 0.25/0.25.

# Deep Focus: mode design sheet

Character: **stable, deep, restrained, atmospheric, non-distracting**, with subtle harmonic
movement. This is AURA's anchor environment: the one that has to survive three hours of work
without asking for attention.

This sheet is a starting design, refined by listening (ticket 12). Numbers are design targets;
tests use looser bounds. See the shared language in
[`../sound-design-language.md`](../sound-design-language.md).

## Why this mode exists

Deep Focus is the default listening context and the hardest to design well. Anything that
announces itself — a bright chord, a fast texture, a filter opening suddenly — breaks the
promise. Its restraint is structural: a narrow harmonic set, a drone-led balance, the slowest
harmonic change after Sleep, and no texture events at all. The interest comes from slow,
low-level movement inside a narrow frame, not from new material.

## Harmonic vocabulary

- **Roots**: E2 82.41 Hz, F2 87.31 Hz, G2 98 Hz, A2 110 Hz. Chosen per Session by the Seed.
  The drone sounds an octave below the shared root, so these put it at 41–55 Hz: deep enough to
  feel grounded, high enough that it is pitch rather than inaudible pressure. (Deeper roots
  were tried first and measured 45% sub-bass with almost no low-mid.)
- **Pitch set** (within one octave): 1/1, 9/8, 4/3, 3/2. Four tones. The major second is a rare
  colour, never a resting place. No third, no sixth: the harmony is open and unresolved without
  being sad.
- **Chord shapes**:
  - *Open fifth* (weight 0.6): 1/1 (0.80), 3/2 (0.70), 2/1 (0.55), 3/1 (0.30).
  - *Fourth stack* (weight 0.3): 1/1 (0.70), 4/3 (0.60), 2/1 (0.60), 8/3 (0.25).
  - *Suspended second* (weight 0.1): 1/1 (0.75), 9/8 (0.30), 3/2 (0.60), 2/1 (0.50).
- **Voicing register**: 65–520 Hz. Wide low intervals; nothing crowded under 120 Hz.
- **Chord changes**: 60–150 s, jittered. The upper voices move by one step at most; common
  tones stay.

## Frequency profile

Drone-led and dark, with a clear but soft low-mid presence.

| Measure                         | Design target          |
| ------------------------------- | ---------------------- |
| Low band (30–250 Hz) share      | 55–68%                 |
| Low-mid (250–800 Hz) share      | 25–35%                 |
| Mid (800 Hz–4 kHz) share        | 5–10%                  |
| High band (>4 kHz) share        | ≤ 2.5%                 |
| Spectral centroid               | 180–320 Hz             |
| High-cut filter                 | 3.5–4.5 kHz            |
| Low-cut filter                  | 28–35 Hz               |
| Spectral tilt                   | about −2.5 dB/octave   |
| Integrated loudness             | −20 LUFS ±1.5 (test)   |

The band shares overlap deliberately; they are not simultaneous constraints on every window.
The test uses a windowed average with tolerance.

**First balance pass, measured (seed 1, three minutes, after the start fade):** sub (20–60 Hz)
2.7%, low (60–250 Hz) 69.8%, low-mid (250–800 Hz) 26.4%, mid (800 Hz–4 kHz) 1.1%, high
(> 4 kHz) 0.006%; centroid 219 Hz; measured tilt about −10.8 dB/octave; integrated loudness
−26.2 LUFS. The low end and centroid are in character. The mode is darker than the −2.5
dB/octave starting target and has very little mid presence; raising the layer brightness
parameters by ~0.1 moved the mid share only slightly. Whether it needs more low-mid or is
correctly dark is an open listening question (ticket 12). The common loudness target is met
by gain staging in ticket 08, not here.

## Modulation

Slow and shallow, but not still. The sound should breathe; a frozen pad reads as synthetic.

- Modulation rate scale: 0.55–0.70 (the engine's designed rates, slowed).
- Modulation depth scale: 0.50–0.65.
- Stereo width: 0.75. Movement is felt more than heard; the image never swims.
- Pad `movement` Parameter: 0.25–0.35.
- Filter movement: one slow arc per 60–120 s, within the brightness range.
- No pan movement faster than one full cycle per 45 s.

## Textures

A single steady bed, no events. This is the defining texture decision for the mode.

- Noise colours: brown 0.60, pink 0.40, air 0.00. Low, soft, like the room's own air.
- Texture events: all weights 0; events per minute {0, 0}.
- The environmental texture layer is effectively silent; the organic noise layer supplies the
  bed. If the engine adds events at zero density, that is a bug, not a design choice.

## Movement and scene evolution

Four scenes, close neighbours:

1. **Deep pedal** — drone at full, pad root + fifth, darkest filter, widest low end.
2. **Open fifth** — pad fifth and octave rise slightly; brightness opens by ~0.05.
3. **Slow swell** — noise bed and swell rise by ~1 dB; filter stays put.
4. **Far horizon** — reverb send up, pad level down slightly, density at its minimum.

- Dwell time: 150–360 s, jittered, never the same order twice.
- Scene ramps: 30–60 s.
- Maximum change rate: brightness 0.04/min; density 0.04/min; swell 0.8 dB/min.
- Variation ranges: brightness 0.18–0.40; density 0.30–0.55; swell −2.5 to +1.0 dB.

## Layer emphasis

Drone and foundation lead; pads are present but soft; noise is a bed; texture events are off.

| Layer                | Nominal level (0–1) | Role                              |
| -------------------- | ------------------- | --------------------------------- |
| Deep drone/sub-bass  | 1.00                | The floor and the root pedal      |
| Atmospheric foundation | 0.90              | Sustained body under the pads     |
| Harmonic pad         | 0.90                | Slow harmonic colour              |
| Organic noise        | 0.85                | Air and room tone                 |
| Environmental texture| 0.80 (no events)    | Reserved; effectively silent      |

## Space

The shortest, most open room of the four modes: enough space to breathe, not so much that the
sound becomes distant.

- Reverb RT60: 5.5 s; damping 3.5 kHz; pre-delay 40 ms.
- Delay: 1.1 s, feedback 0.18, filtered; used only on the pad, subtly.
- Pad reverb send 0.85, delay send 0.35; foundation reverb send 0.75.

## Controls (design intent)

- **Intensity**: low settings thin the pad and lower the noise; high settings fill the low-mid
  and raise density to the top of 0.55. Never raises the high band above target.
- **Movement**: scales rate/depth ×0.5–×1.3 and moves stereo width between 0.6 and 0.9, within the maximum
  change rate. At 0 the mode still breathes very slowly, but the filter stops wandering.
- **Texture**: shifts balance towards the noise bed; at 1 the pad drops ~2 dB and the bed rises
  ~2 dB. Events stay off.

## Transition behaviour

- Transition into Deep Focus: 16 s.
- From Sleep: the dark low pedal opens gradually; avoid a momentary bass build-up when the two
  drones overlap.

## What to listen for

- Does the low end stay round, or turn into pressure after 20 minutes?
- Is there any audible beat between the drone and the foundation when they share the root?
- Does a chord change ever sound like an event rather than a shift?
- Is the pad audible enough to give the mode colour without becoming the subject?
- On a phone speaker, does the mode still have body, or does it thin out?

## Open questions for the listening pass

- The 9/8 colour may be too rare to justify; if it never appears, remove it from the pitch set.
- The pad level (0.60) is conservative. It may need to rise if the mode feels hollow in the
  midrange on headphones.
- The noise bed's brown/pink mix may read as "hiss" at very low volumes; check at the quietest
  comfortable level.
- Scene dwell may be too long for the first ten minutes; consider a slightly shorter first
  dwell.

## Coloured noise (second Soundscape, 2026-11-29)

**Why it exists.** For working inside a steady bed of sound rather than over music: a coloured-noise Soundscape, at the owner's request, balanced between dark and bright (the middle of the colour range is the setting they use). It's the noise-led counterpart to the flagship's held chords, inside the same Mode, limits and restraint.

**Design.** Organic noise alone; every other Layer is silent, in every Scene.

- **Colour.** The organic-noise Layer's two wide bands: brown "wind" around 320 Hz and pink "rain" around 900 Hz, each about two octaves wide, with no "air" band (2–5 kHz is where noise becomes tiring). The Layer's brightness slides both bands up or down an octave; 0.5 is the middle.
- **Steady, not weather.** The bands' own gusts are held back by a low modulation depth (0.3, against the flagship's 0.58) and a slow rate. The swell walk moves at most −1.5 to +0.75 dB.
- **Space.** A short, dark room (3 s, damped at 3 kHz) and no delay: delay on noise reads as comb filtering.
- **Its own Scenes** ([ADR 0018](../adr/0018-presets-may-bring-their-own-scenes.md)): Middle (weight 1), Darker (noise brightness 0.4), Lighter (0.58) and Slow swell, on the Mode's 150–360 s dwell and 30–60 s ramps. The colour drifts a little either side of the middle, never far.
- **Harmony** is present only because the schema requires it; nothing voices it.
- **Colour control** (Sound controls → Colour, Dark to Bright). The slider's centre is the design's middle (noise brightness 0.5); its ends are 0, deep brown (centroid about 270 Hz), and 0.75, brighter (about 600 Hz). Set, the colour holds against the Scenes; untouched, it drifts. Remembered per Soundscape, and a favourite saved afterwards keeps it.
- **Its own presence ceiling at the bright end.** The middle measures 2.0–2.6% in 2–5 kHz; the bright end 4–4.6%, past Deep Focus's 3%. Coloured noise's bright end is allowed up to 5% (`SOFT_NOISE_MAX_PRESENCE`), its defaults still within 3%.
- **Listening log, colour.** 2026-11-29, owner, comparing 0.25, 0.50, 0.54, 0.65 and 0.75: "0.75 I guess, but that sounded the same." The bright clips were close together (centroid about 480–600 Hz) and the change sits mostly in the lows and low-mids, which laptop and phone speakers barely reproduce; so the range was widened to 0–0.75 (centroid 270–600 Hz) rather than only raised. Worth a check on headphones.

**Listening log.** 2026-11-29, owner: first version (noise over a faint low drone at 41–49 Hz): "the noise sounds great, but I want the undertone removed"; "it should just be organic noise". The drone was removed; the noise is unchanged.

**Measured, without the drone** (Seeds 1–3, 2 min; Seed 1, 15 min; `npm run audition`): −19.9 to −20.5 LUFS (output trim +4.5 dB, unchanged: the drone had added under 0.2 LU), true peak −8.4 to −9.4 dBFS, centroid 457–493 Hz; below 60 Hz 1.1–1.4% (the low edge of the noise itself), 60–250 Hz 35–39%, 250–800 Hz 45–49%, 800 Hz–4 kHz 13–15%, above 4 kHz 0.2%. Within every Deep Focus limit at the defaults, the control corners and the extreme personal profiles.

**Listen for** (`renders/audition-deep-focus.soft-noise-*.wav`): whether the slow colour drift is felt over minutes rather than heard happening; any hiss, whoosh or pumping; fatigue after 15 minutes.

## Coloured noise's Colour field (2026-11-30, soundscape-library ticket 03)

A square field and one marker (the noise icon) in place of the Colour slider. The ticket
suggested reusing the Nature grid's cells of noise colours; Coloured noise has only two bands
(pink around 900 Hz, brown around 320 Hz), and an air band would break Deep Focus's presence
limit, so the field is two continuous axes instead, over one marker-drag component shared with
the Nature blender (`usePadDrag`):

| Axis | Parameter | Ends | Centre |
|---|---|---|---|
| Across: Dark → Bright | `organic-noise.brightness` | 0 → 0.75 (every band −1 octave → +½ octave) | 0.5, the design |
| Down: Light → Deep | `organic-noise.low` | 0 → 1 (the brown band −18 dB → +6 dB) | 0.5, the design |

`low` holds the loudness as it moves (`lowLevelling`, from a measured 77% loudness share for
the brown band): across the field Coloured noise measures −19.5 to −20.2 LUFS where it would
otherwise swing from −26 to −15. Both glide (1–2 s), so a fast drag has no click
(`soft-noise.test.ts`). With the rumble taken out, the share in 2–5 kHz grows: 17% at the light,
bright corner, held to its own ceiling (`SOFT_NOISE_LIGHT_MAX_PRESENCE`, 20%). The dark, deep
quarter keeps Deep Focus's 3%. **Listening PENDING:** is the light half pleasant, or should the
field stop short of 0?

## Tuned values (2026-11-28)

What the flagship Preset (`src/engine/modes/catalogue.ts`) actually ships with after the sound
design phase's measurements. The numbers above are the design targets these were tuned from.
**None of this has been checked by ear yet**; ticket 12's listening pass may change any of it.

- **Loudness:** output trim +2.4 dB, measured −20.0 / −20.9 / −19.8 LUFS on seeds 1–3 (target −20 ±1.5).
  Peaks −7 to −10 dBFS; the limiter is idle.
- **Centroid:** 182 Hz (seed 1, three minutes). The engine's materials are darker than the
  design ranges above (audio-engine ticket 12), so the brightness order between Modes is what's
  held, not the absolute range.
- **Brightness variation:** 0.18–0.40.
- **Transitions:** 16 s into this Mode; a transition lasts the longer of the two Modes'.
- **Scenes:** dwell 150–360 s, ramp 30–60 s. A transition's conductor waits for the
  transition to end. Each chord change moves at most two voices.
- **Listener macros, reach at 0 and 1:** intensity −6 to +3 dB; brightness −0.2 to +0.1; movement ×0.4–1.3; density −0.2 to +0.15; no event-rate reach (no events); space −12 to +3 dB; texture −6 to +4 dB.
- **Personalisation caps, less/more in macro units:** intensity 0.25/0.25; movement 0.25/0.15; brightness 0.25/0.15; density 0.25/0.2.
- **Nature (ADR 0021):** Morning (birds) −4 dB, Thunder −4 dB, Leaves −2 dB, Fire (bonfire) −2 dB, Night (crickets) −2 dB from their design (`natureTrimDb`): birdsong, a roll, a pop, a rustle of leaves or a near cricket pulls attention, so they sit back. Level only.

## ADHD (2026-11-30)

ADHD was first designed here as a third Deep Focus Soundscape (the flagship's key, harmony and room
with a beat on, more events and faster harmony), and then became its own Mode (soundscape-library
ticket 04). Its design sheet is [`adhd.md`](./adhd.md).

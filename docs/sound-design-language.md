# AURA sound design language

What makes AURA sound like AURA, and the rules every Soundscape follows. This is the reference
for writing Mode definitions and Presets (handoff 3) and for judging whether a new sound
belongs. It describes character, never effect: AURA's sounds are described by what they sound
like, never by what they supposedly do to the listener.

Related: [`architecture.md`](./architecture.md) (engine and signal path),
[`GLOSSARY.md`](../GLOSSARY.md) (the vocabulary), and the per-mode design sheets in
[`modes/`](./modes/).

## The sound in one paragraph

AURA is a deep, dark, slowly moving ambient instrument. Its sound sits low and spacious, with
a soft top end, no rhythmic pulse outside the Pulse Layer (an optional beat, off unless
chosen, [ADR 0019](./adr/0019-rhythm-lives-in-the-pulse-layer.md)) and no melodic phrases:
sustained tones, slow harmonic
shifts, filtered air and occasional soft texture events, all inside one large room. It should
feel inhabited rather than generated, and after an hour it should not have announced a single
thing. Four environments share this language but are structurally different: Deep Focus,
Creative, Relax and Sleep each have their own harmonic vocabulary, frequency profile,
modulation character, textures, movement and generative variation. Difference in settings alone
is not enough; if two modes could be made to sound alike by moving a few sliders, they are not
designed yet.

## Tuning: just intonation

Pitched material uses **just-intonation ratios relative to a root note chosen for the Session**
by the seeded Random source (see [ADR 0009](./adr/0009-just-intonation-over-equal-temperament.md)).
Sustained tones at pure ratios beat less than equal-tempered ones, which is why the pad,
foundation and drone all use them. The cost is that just intonation does not suit modulating
through remote keys; AURA does not need that.

The ratio vocabulary, named and shared across modes:

| Name                | Ratio    | Cents (approx.) | Character in AURA                         |
| ------------------- | -------- | --------------- | ----------------------------------------- |
| Unison              | 1/1      | 0               | The root pedal. Present in every mode.    |
| Major second        | 9/8      | 204             | A soft opening colour; used sparingly.    |
| Major third         | 5/4      | 386             | Warmth; Relax and Creative.               |
| Perfect fourth      | 4/3      | 498             | Open, neutral; Deep Focus and Relax.      |
| Perfect fifth       | 3/2      | 702             | Open and stable; the core of every mode.  |
| Major sixth         | 5/3      | 884             | Warm lift; Relax and Creative.            |
| Harmonic seventh    | 7/4      | 969             | A soft, slightly smoky colour; Creative.  |
| Major seventh       | 15/8     | 1088            | Rare, bright colour; Creative only.       |
| Octave              | 2/1      | 1200            | Doubling; always available.               |

No mode uses equal-tempered chords, and no mode adds a minor second, tritone or minor seventh
below the harmonic seventh. Those intervals are not wrong in music; they are wrong for a sound
the listener keeps on for hours without attending to it.

## Harmony and motion

- **A pedal root anchors everything.** The foundation and drone hold the Session's tonal root
  while the pads move above it. The root never changes within a Session.
- **Harmony moves by voice-leading.** A chord change moves at most one or two voices at a
  time, over many seconds. Common tones are held. There are no full chord jumps and no
  melodic lines.
- **Chord shapes are open.** Voicings favour root, fifth and octave, with colour tones placed
  high and soft. Low-register spacing is wide (no interval below a fifth under 120 Hz) so the
  low end stays round instead of muddy.
- **Change is slow by design.** Chord changes sit inside each mode's range, from 30 s at the
  fastest (Creative) to three minutes at the slowest (Sleep). A listener who checks the clock
  should not be able to predict the next change.

The **generative director** owns chord choice and timing (see `GLOSSARY.md`). The **conductor**
owns slower scene-level change (below). They are separate: harmony is not scenery.

## Space

One shared acoustic character: a large, dark, diffuse room, never a small bright plate.

- **Reverb**: a convolution reverb with a procedurally generated impulse response. RT60
  4.5–8 s depending on mode, damping between 2.5 and 5.5 kHz, pre-delay 30–70 ms. The room is
  longest and darkest in Sleep, shortest and most open in Deep Focus.
- **Delay**: one cross-fed stereo delay, 0.7–1.3 s, feedback never above 0.35, filtered on the
  return. It is used sparingly, mostly on texture events and glints, and never produces an
  audible rhythmic echo.
- **Sends sit behind the sound**: reverb sends are high (0.8–0.95) and delay sends low-moderate
  (0.15–0.5), so space is part of the sound, not an effect applied to it.
- **Stereo is wide but mono-safe.** Movement comes from slow pan and decorrelated reverb, not
  from phase tricks. Every mode must survive a mono fold-down: nothing may cancel on a phone
  speaker. The engine's mono-loss check enforces this.

## Spectral safety

Every mode stays inside one shared envelope, then narrows it for its own character:

- **No harsh highs.** Energy above 4 kHz stays below 7% of total energy in any mode. Each mode
  has a tighter target (Deep Focus and Relax under 3%, Sleep under 1%). High-cut filters never
  open beyond 8 kHz.
- **No boomy sub-bass.** The master high-pass sits at 25 Hz. Energy from 30–60 Hz stays below
  15% of total in any mode (12% in Sleep), and low-frequency content is centred rather than
  wide so it does not disappear in mono.
- **No whistles.** No narrow spectral peak may stand more than 6 dB above its neighbours as a
  design target; the shared assertion allows 10 dB as a hard safety limit. Filter Q is capped
  per type (resonant filters are not used for colour).
- **The top end is always filtered, never raw.** Pitched layers and noise are low-passed; a
  gentle master tilt finishes the spectrum.

## Evolution: the conductor and scenes

Each Mode is not a fixed patch but a small set of designed **scenes**: states of voicing,
texture mix, filter target, modulation depth and layer balance. The **conductor** moves between
them:

- choices are weighted, and the last two scenes are excluded, so the same sequence never comes
  back; every Mode therefore has at least four scenes (with three, excluding two would force a
  repeating cycle);
- each scene holds for a dwell time inside the mode's range (60 s for Creative up to 10 min for
  Sleep), varied by the seeded Random source;
- every change is a long ramp, measured in tens of seconds; nothing is triggered rhythmically;
- the conductor respects the mode's variation ranges and maximum rate of change.

The conductor is not a song structure. Scenes are close neighbours, not sections: a listener
should notice that the sound has changed only in hindsight.

## Textures: procedural, abstract

All textures are synthesised procedurally from noise and resonant sources
(see [ADR 0010](./adr/0010-procedural-textures-over-samples.md)). There are no recorded
samples. This keeps the app offline and small, and lets textures vary endlessly.

- **Noise beds** are filtered pink, brown and air-like noise. Brown is the body, pink the
  presence, air the faint top.
- **Texture events** are short, soft and sparse: *glints* (a brief tonal spark from the current
  harmony), *grains* (filtered noise particles) and *distant resonances* (a quiet, decaying
  band). Each has a soft attack and a natural decay.
- Textures are evocative, not literal: they suggest air, distance, rain-like grain or water-like
  movement without imitating a field recording. Nothing should be identifiable as an object.

## Loudness

All modes are gain-staged to a **common integrated loudness target of −20 LUFS** (K-weighted,
measured over a steady five-minute render; starting point, refined by ear). Switching modes
must not make the listener reach for the volume. The safety limiter stays mostly inactive:
levels are set so the mix peaks well below the ceiling, and loudness is matched by gain staging,
not by compression.

Layer levels in the mode sheets are **engine values**, not linear balance: the engine applies a
cubic taper (level 0.9 is about −2.7 dB, not −0.9 dB), and the layers are already gain-staged
against each other. The sheets therefore keep levels close to 1 and express emphasis by a few
dB, never by muting a layer.

## Controls

Three mode-relative **macros** are exposed through the existing Parameter facade:

- **Intensity** (0–1): fuller or sparser. Scales layer levels within ±2 dB, density within the
  mode's range, and event density within ×0.5–×1.5.
- **Movement** (0–1): scales modulation rate and depth and moves stereo width within the
  mode's designed range, and inversely scales scene dwell, within limits that keep the mode
  inside its maximum rate of change.
- **Texture** (0–1): shifts the balance between pitched layers and noise/texture within ±3 dB,
  and scales event density within ×0.5–×1.5.

A macro maps onto each Mode definition's own ranges, so it can never push a mode out of
character. Defaults live in Preset data so handoff 4 can bias them later.

## Transitions

Changing Mode is a designed transition, never a cut. Set mode runs it internally; the UI never
coordinates crossfades.

- Duration is mode-dependent and always between 10 and 20 s. Transitions into Sleep are the
  slowest (20 s), then Relax (18 s), Deep Focus (16 s) and Creative (14 s); a transition uses
  the longer of the two modes' times.
- Harmony moves by voice-leading towards the new mode while layers, spectral balance and space
  crossfade. The old and new tonal centres must not clash: the new root is reached through
  common tones where possible, and the crossfade is spectrally shaped so the mid-band never
  momentarily doubles.
- Changing mode again during a transition retargets from wherever the transition currently is.
  There is no restart and no jump.

## Sleep

Sleep has two product behaviours beyond its sound design:

- **Top end darkens across the session.** Over roughly 90 minutes the high-cut and brightness
  target drift downward (starting points: high-cut 3.5 kHz → 2.2 kHz, brightness target −0.08).
  The change is slow enough to be inaudible as it happens.
- **Sleep timer and wind-down.** An optional timer (15, 30, 45, 60 or 90 minutes) is scheduled
  on the audio clock. Its final wind-down lasts 20% of the timer, clamped to 2–5 minutes: level
  ramps to silence while the high-cut lowers to about 1.5 kHz and modulation slows to about
  40% of its rate. It reaches true silence and then stops the engine. Cancelling or extending
  recovers smoothly. Stop accepts an optional long fade-out (15 s; Sleep default 20 s).

Background and screen-locked playback on mobile cannot be guaranteed by the browser; this is a
documented limitation, owned by handoff 6.

## The four environments at a glance

| Aspect                | Deep Focus          | Creative              | Relax                 | Sleep                 |
| --------------------- | ------------------- | --------------------- | --------------------- | --------------------- |
| Character             | Stable, deep        | Expansive, exploratory| Warm, spacious        | Minimal, low          |
| Harmonic colour       | Open fifths/fourths | Seconds, sixths, ninths | Ninths, sixths      | Root, fifth, octave   |
| Brightness rank       | 3 (≈ Relax)         | 1 (brightest)         | 2                     | 4 (darkest)           |
| Layer emphasis        | Drone, foundation   | Pads, texture         | Pads, foundation      | Drone, noise          |
| Change rate           | Very slow           | Slow but liveliest    | Slow                  | Slowest               |
| Texture events/min    | 0 (steady bed)      | 1.5–4.5               | 0.8–2.5               | 0                     |
| Stereo width          | Narrow-ish          | Widest                | Medium-wide           | Narrow                |
| Space                 | Shortest, open      | Long, open            | Long, soft            | Longest, darkest      |
| Transition into       | 16 s                | 14 s                  | 18 s                  | 20 s                  |

## What is out of bounds

- No rhythmic pulse outside the Pulse Layer (ADR 0019), no arpeggios, no melodic hooks, no
  chord stabs. The Pulse itself holds a steady tempo, sits under the bed, and is never fed to
  the long delay.
- No raw oscillator tone, no unfiltered noise, no bright hiss, no resonant whistle.
- No sudden level, filter or pan changes; no scene changes that read as events.
- No recorded samples or field recordings.
- No scientific or cognitive-benefit claims in docs, UI copy or commit messages.
- No mode that is merely another mode with a different volume or pitch.

## How these numbers are used

Every number in this document and the mode sheets is a **design target**, not a test constant.
Tests use deliberately looser bounds so they catch a mode leaving its character without failing on
taste. The final tuned values are written back here and into
[`development-status.md`](./development-status.md) after the listening passes (ticket 12). Until
then, treat them as starting points to refine by ear.

## Documents and decisions

- [`modes/deep-focus.md`](./modes/deep-focus.md)
- [`modes/creative.md`](./modes/creative.md)
- [`modes/relax.md`](./modes/relax.md)
- [`modes/sleep.md`](./modes/sleep.md)
- [ADR 0009: just intonation over equal temperament](./adr/0009-just-intonation-over-equal-temperament.md)
- [ADR 0010: procedural textures over samples](./adr/0010-procedural-textures-over-samples.md)
- [ADR 0011: the conductor and scene model](./adr/0011-conductor-scene-model.md)
- [ADR 0019: rhythm lives in the Pulse Layer](./adr/0019-rhythm-lives-in-the-pulse-layer.md)

## Shared tuned values (2026-11-28)

- **Loudness:** every Mode is levelled at −20 LUFS by its Preset's `output.gainDb`. Checked
  ±1.5 in tests; measured within ±1 on seeds 1–3, with the limiter idle.
- **Voice-leading:** at most two new tones per chord change, enforced by the director
  (`MAX_MOVING_VOICES`). It never returns to one of the last two chords, even to voice-lead.
- **Transitions:** 14–20 s by Mode (the longer of the two). Checked click-free, without steps
  beyond the Modes' own, and with roughness within 1.5× either side.
- **Sleep timer:** wind-down 20% of the timer (2–5 minutes). Stop fades 2.5–120 s, with Sleep's
  default 20 s.
- **Macros:** 0.5 is the Preset as designed. Each Preset narrows the reach to its character;
  see each Mode sheet's "Tuned values".
- **Not yet heard.** All of this is from measurement. Ticket 12's listening pass decides.


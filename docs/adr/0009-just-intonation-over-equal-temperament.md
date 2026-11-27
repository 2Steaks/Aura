---
Status: accepted
---

# Just intonation over equal temperament for pitched material

All pitched material in AURA (harmonic pad, atmospheric foundation, deep drone) is tuned to
just-intonation ratios relative to a root chosen for the Session by the seeded Random source.
The alternative — equal temperament, the default of every synth — was rejected for this
product.

## Context

AURA holds sustained tones for tens of seconds and layers them with a drone that may sound for
hours. In equal temperament, the fifth is about 2 cents narrow and the major third about 14
cents wide. On short notes that is invisible; on long, layered drones it produces slow beating
between partials that should be still. The listener may not identify it as tuning, but it reads
as thickness, roughness or "synth-like" instability. Just ratios make the shared partials line
up, and what slow beating remains comes from the deliberate detuning of pairs (a designed
0.05–0.2 Hz), not from the tuning system.

AURA's harmony moves by voice-leading over long ramps inside one tonal centre per Session. It
does not modulate to remote keys, does not play melodies and does not need enharmonic
equivalence. Those are the cases where equal temperament earns its keep.

## Considered options

- **Equal temperament everywhere.** Simple, familiar, and every synth does it. Rejected: audible
  beating on sustained fifths and thirds, and it undermines the "one calm room" character.
- **Just intonation with a fixed root per Session (chosen).** Pure intervals, no beating from
  tuning, and the root can be chosen from a mode-specific range by the Seed. The cost is that
  ratios are fixed relative to one root; a pitch set is a set of intervals, not a key that can
  modulate.
- **Just intonation with adaptive tuning.** Retune ratios as the chord moves. Rejected: it
  requires a pitch-tracking mechanism the product doesn't need, and the retuning itself can be
  audible on sustained tones.
- **Pythagorean or meantone tuning.** Interesting colour, but narrower in practice and harder to
  explain; no benefit for this music.

## Consequences

- Each Soundscape configuration carries roots and a pitch set as ratios; the engine derives
  frequencies from them. The root is chosen once per Session and held; the foundation and drone
  pedal it while the pads move above it.
- Mode definitions choose their pitch sets from the shared ratio vocabulary in
  [`sound-design-language.md`](../sound-design-language.md). They cannot introduce intervals
  outside it without a design decision and an update to that document.
- Octave displacement is used freely to fit the voicing register; ratios are always within one
  octave before displacement.
- Tests assert on rendered audio, not on tuning internals. A tuning regression would show up as
  beating, roughness or a spectrum that drifts; the listening pass remains the final judge.
- If AURA later adds melodic material or key modulation, this decision must be revisited. That
  is out of scope for the current product.

# ADHD: mode design sheet

Character: **steady, busy, grounded**. Deep Focus's key and room with more going on: a soft,
steady beat from a drum machine, chords that move about twice as often, and small sounds
drifting through. For a listener who finds Deep Focus too still. Named as the owner asked;
described only by how it sounds, never by an effect on attention or anything else
(`CLAIM_WORDS`).

This sheet is a starting design, refined by listening. The data is `adhd.flagship` in
`src/engine/modes/catalogue.ts`. See the shared language in
[`../sound-design-language.md`](../sound-design-language.md) and
[Deep Focus](./deep-focus.md), which it builds on.

## Why it is its own Mode

ADHD started as a Deep Focus Soundscape. It became a Mode (soundscape-library ticket 04) because
it is a category on the home screen, has its own listener (its own remembered macros, beat,
favourites and what AURA learns from them), and because "Deep Focus plus a beat" undersells the
difference by ear. Deep Focus asks nothing of you: it has no events, a beat is off, and chords
change every one to two and a half minutes. ADHD always has something small happening.

## How it differs from Deep Focus, by ear

| | Deep Focus | ADHD |
|---|---|---|
| Beat | Off (the listener may turn it on) | **On**: Minimal on the drum machine, about 107 BPM, close and dry, under the bed |
| Chord changes | 60–150 s | **35–80 s** |
| Texture events | None | **4–8 a minute**: soft grains, the odd low resonance, rare glints |
| Movement | Slow, shallow | Livelier: modulation rate ×0.85, depth ×0.7 (Deep Focus is slower and shallower); pad, foundation and noise movement 0.5 |
| Noise colour | Pink and brown | Pink and brown with a little air |
| Scenes | Dwell 150–360 s | **90–240 s**, ramps 20–45 s: it moves on sooner |
| Visual | Deep blues, slow | Blues warmed to teal, quicker flow |

## Harmonic vocabulary

Deep Focus's, unchanged: roots E2–A2, pitch set 1/1, 9/8, 4/3, 3/2, open fifths and fourth
stacks over the drone. No thirds, so nothing pulls emotionally; the busier surface sits on a
harmony that never resolves or asks for attention.

## Frequency profile and loudness

Deep Focus's envelope (`ACCEPTANCE.adhd`): high band under 5%, presence under 3%, and its
loudness target (−20 LUFS). The beat and glints add a little top: the macro sweep allows 3% in
the high band against Deep Focus's 2.5%.

## Limits it lives with

- **Cost.** It is the busiest flagship: every Layer, the beat and texture events at once, 426
  live nodes at its busiest against Deep Focus's 262 (the sanity cap went to 450; architecture
  §11). Oscillators stay within budget (22 of 32). **A phone run is PENDING.**
- **Transitions.** Relax → ADHD measures 1.52× the rougher side's roughness mid-crossfade (limit
  1.6×), the highest of the twelve pairs: Relax's ninths under ADHD's beat and events.
  **Listen PENDING.**
- Distinct from Deep Focus by the distinctness test's measure (spectral balance, change per
  minute, width), not only by its beat.

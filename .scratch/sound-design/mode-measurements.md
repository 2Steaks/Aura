# Mode measurements (first balance pass)

Working measurements for the four flagship Presets, used to tune the data and to give the later
listening passes a starting point. Not a substitute for listening.

- **Date:** 2026-11-27
- **Engine:** audio-engine ticket 06 plus the in-progress ticket 07 texture layer (uncommitted at
  measurement time). Deep Focus and Sleep schedule no texture events, so their numbers are
  unaffected by that work; Relax and Creative must be re-measured once ticket 07 lands.
- **Method:** `createEngine({ soundscapes: FLAGSHIP_SOUNDSCAPES })`, `setMode`, fixed seed 1,
  180 s offline render, analysis from `FADE_IN_SECONDS + 2` (after the start fade). Bands:
  20–60 Hz sub, 60–250 Hz low, 250–800 Hz low-mid, 800 Hz–4 kHz mid, > 4 kHz high. Loudness is
  the BS.1770-style integrated measure from `src/testing/audio-assertions.ts`.
- **Tests:** `src/engine/modes/{deep-focus,sleep,relax,creative}.test.ts`.

| Mode        | Sub    | Low    | Low-mid | Mid    | High    | Centroid | Tilt (dB/oct) | Loudness (LUFS) |
| ----------- | ------ | ------ | ------- | ------ | ------- | -------- | ------------- | --------------- |
| Deep Focus  | 2.7%   | 69.8%  | 26.4%   | 1.1%   | 0.006%  | 219 Hz   | −10.8         | −26.2           |
| Creative    | 0.12%  | 47.9%  | 42.3%   | 9.6%   | 0.071%  | 394 Hz   | −8.5          | −27.0           |
| Relax       | 1.8%   | 66.4%  | 30.5%   | 1.3%   | 0.016%  | 246 Hz   | −10.1         | −26.5           |
| Sleep       | 18.3%  | 65.8%  | 14.9%   | 0.94%  | 0.002%  | 157 Hz   | −11.6         | −27.8           |

## What the numbers say

- **The brightness order holds:** Creative (394 Hz) > Relax (246 Hz) > Deep Focus (219 Hz) >
  Sleep (157 Hz). This is the order the design asks for, with Deep Focus ≈ Relax.
- **Every mode is darker than its starting target.** The high band is almost empty everywhere
  (0.002–0.07%), and tilt is −8.5 to −11.6 dB/octave where the sheets aimed at −1.2 to −3.
  Raising the layer brightness parameters by ~0.1 moved the Creative centroid only ~15 Hz, so
  the ceiling is the engine's materials, not the Preset alone. This is the main open listening
  question: is the result correctly deep and dark, or muffled?
- **Deep Focus, Relax and Sleep are low-heavy** relative to their sheet targets (low band
  66–70% against 40–68% targets). The low-mid is present in Relax (30.5%) but thin in Sleep
  (14.9%). Sleep's sub band is 18.3%, above its 12% starting target even after lowering the
  drone's sub parameter; the body harmonics are doing the audible work.
- **Creative is structurally distinct**, not just quieter or lower: mid 9.6% vs ≤1.3% in the
  others, low-mid 42.3%, highest centroid. It is the one mode that is clearly more than a
  settings change.
- **Loudness spread is 1.7 LU** across the four (−26.2 to −27.8 LUFS); the common target is
  −20 LUFS. Gain staging (audio-engine ticket 08) sets the common level; the spread itself is
  small enough to trim there rather than in the Presets.
- **First-pass design corrections already applied:** Deep Focus and Sleep roots were raised
  because the drone sounds an octave below the shared root and the first values put most of the
  mix below 60 Hz; all Presets' layer levels were moved close to 1 after realising the engine's
  cubic level taper made the first values 10–18 dB apart.

## Next

1. Re-measure Relax and Creative after audio-engine ticket 07 is committed (texture events).
2. Keep these numbers in the tests as loose in-character bounds; widen or tighten only with a
   reason.
3. Match loudness and trim the low end in audio-engine ticket 08 / sound-design ticket 08.
4. Decide the brightness question by ear in ticket 12; if the modes need more air, the change
   belongs in the engine's materials or the master tilt, not in a pile of parameter overrides.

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

# Second pass: after audio-engine tickets 07–09 (2026-11-28)

- **Engine:** commit `9a01e70`: texture events, the +4 dB master trim, the master guardrail
  low-pass and tilt shelf, mode transitions, the conductor and the two-voice limit. Measured in a
  clean worktree, so no uncommitted engine work is included.
- **Method:** as above, but with `presets: FLAGSHIP_PRESETS, modes: MODE_DEFINITIONS`, so the
  conductor runs. Per-Layer loudness is soloed with the conductor **off** (`modes: {}`): Scene
  ramps restore levels that `solo()` muted, so soloed numbers taken under the conductor are wrong.
- Sleep is measured after its noise bed was lowered (below).

| Mode        | Sub    | Low    | Low-mid | Mid   | High  | Centroid | Tilt (dB/oct) | Loudness (LUFS) |
| ----------- | ------ | ------ | ------- | ----- | ----- | -------- | ------------- | --------------- |
| Deep Focus  | 2.7%   | 77.8%  | 18.7%   | 0.76% | 0.00% | 182 Hz   | −11.8         | −22.4           |
| Creative    | 0.12%  | 52.8%  | 43.5%   | 3.5%  | 0.08% | 349 Hz   | −8.7          | −22.7           |
| Relax       | 1.8%   | 68.7%  | 27.9%   | 1.6%  | 0.01% | 257 Hz   | −10.4         | −22.4           |
| Sleep       | 20.2%  | 67.7%  | 11.5%   | 0.59% | 0.00% | 140 Hz   | −13.4         | −24.8           |

Soloed Layer loudness (LUFS, 60 s, conductor off). "—" means the Layer is silent by design (no
texture events):

| Mode        | Pad   | Foundation | Drone | Noise | Texture |
| ----------- | ----- | ---------- | ----- | ----- | ------- |
| Deep Focus  | −25.9 | −30.2      | −28.2 | −31.3 | —       |
| Creative    | −23.9 | −29.5      | −34.4 | −35.1 | −37.5   |
| Relax       | −25.7 | −29.7      | −30.9 | −36.1 | −36.7   |
| Sleep       | −32.4 | −32.6      | −28.4 | −29.9 | —       |

## What changed and what it says

- **Sleep's noise bed lowered 2.4 dB** (`organic-noise` 0.95 → 0.87; Scenes `night-air`
  0.98 → 0.90 and `low-tide` 0.92 → 0.84, keeping their designed +1 and −1 dB). At 0.95 the
  brown-heavy bed measured −27.6 LUFS, louder than the drone (−28.4), though the sheet calls
  Sleep "drone-led, with the noise bed as the second presence". It now sits 1.5 dB under the drone.
- **The cost of that:** Sleep's mix fell from −24.0 to −24.8 LUFS, its low-mid from 15.0% to
  11.5%, and its sub share rose to 20.2% (target 12%). The noise was supplying Sleep's low-mid
  body; the drone's sub is now more exposed. Open for ticket 08 and the ear: lower the drone's
  `sub` Parameter, or give the foundation more low-mid.
- **Loudness is 2.4–4.8 LU under the −20 LUFS target** in every Mode, outside the ±1.5
  tolerance. Layer levels can't close the gap (most are 0.85–1, and the cubic taper makes 1 =
  0 dB). The master trim was set on the neutral mix, and the darker flagships measure lower
  K-weighted. Proposed to the audio-engine session: a per-Soundscape output trim
  (`output.gainDb`, ±6 dB) applied at the master, with values of about +2.4 / +2.7 / +2.4 / +4.8 dB.
- **The noise bed spans 6.2 dB across Modes** (Sleep −29.9 to Relax −36.1). That's designed
  contrast, but a transition between the extremes raises the noise ~6 dB over 10–20 s. Ticket
  09's loudness-jump test decides whether that's acceptable.
- **The brightness order still holds:** Creative 349 > Relax 257 > Deep Focus 182 > Sleep
  140 Hz. The master tilt shelf darkened every Mode a little; Creative's mid band fell from 9.6%
  to 3.5%.

# Third pass: levelled (2026-11-28)

Per-Preset `output.gainDb` (audio-engine `29ec275`): Deep Focus +2.4, Creative +2.7, Relax
+2.4, Sleep +4.8 dB. With the conductor, 180 s, from the end of the fade:

| Mode       | Seed 1 | Seed 2 | Seed 3 | Peaks (dBFS)  | Short-term max (LUFS) |
| ---------- | ------ | ------ | ------ | ------------- | --------------------- |
| Deep Focus | −20.0  | −20.9  | −19.8  | −7.9 to −9.5  | −16.8 to −19.0        |
| Creative   | −20.0  | −20.6  | −20.3  | −8.9 to −9.0  | −17.7 to −18.2        |
| Relax      | −20.0  | −20.6  | −19.2  | −7.0 to −9.9  | −15.7 to −18.0        |
| Sleep      | −20.0  | −20.0  | −19.5  | −8.3 to −8.6  | −16.8 to −17.4        |

All within ±1 LU of the target across Seeds; the Seed spread (up to 1.4 LU, Relax) comes from
the root and the chord path. Peaks stay under −6 dBFS, so the limiter is idle. The Mode tests
assert −20 ±1.5 on Seed 1.

Open for the ear: Sleep is now as loud as the waking Modes by measurement, as the design asks.
Whether a Sleep at −20 LUFS still *feels* quieter (darker, sparser, slower) or needs a lower
target is a ticket 12 listening question. The language doc's single target would then need an
exception.

# Correction: low-band shares (2026-11-28)

The first two passes measured band shares with 12 Hz FFT bins. A fundamental between 60 and 70 Hz
lands largely in the 58.6 Hz bin, so **"sub" was overstated whenever a Seed picked a root near
65 Hz** (Sleep's 65.41 Hz root on Seed 1: 18–20% reported, 0.4% real). Band shares now use 2.9 Hz
bins (`BAND_FFT_SIZE` in `src/testing/audio-assertions.ts`). Sleep, seeds 1–3, with the
corrected resolution: below 60 Hz 0.4 / 0.6 / 0.5%; low 88.6 / 82.0 / 85.5%; low-mid
10.4 / 16.7 / 13.5%. The centroid and tilt use the original resolution and are unaffected.

# 05: Sleep flagship Soundscape

**What to build:** A Sleep mode that is minimal, deep, low-stimulation and fine to leave playing all night. Its harmony is mostly root, fifth and octave in a very low register, with very sparse pitched content over a soft, low noise bed. It has the slowest, shallowest modulation, the longest scene dwell times and the darkest top end. It is drone-led. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 04

**Status:** ready-for-agent

- [x] Sleep Mode definition and flagship preset, with all six aspects distinct from Deep Focus in structure
- [x] Test (long render, several minutes or more): peak, click, NaN and silence checks pass
- [x] Test: frequency profile is within Sleep bounds, the darkest of all modes; no excess sub-bass despite the low register
- [x] Test: no resonances; mono-compatible; loudness within tolerance of the common target
- [x] Test: change over time stays below Sleep's maximum rate, which is lower than Deep Focus's; no repetition detected
- [ ] WAV excerpt and listening notes recorded

## Comments

**2026-11-27, in progress (not resolved).** The Sleep Mode definition and flagship Preset exist as data (`src/engine/modes/catalogue.ts`) with root/fifth/octave harmony, a brown-dominant steady noise bed, no texture events, the slowest modulation, a session-curve field and three scenes. `src/engine/modes/sleep.test.ts` passes its initial eight checks on a 180 s seed-1 render: healthy, click-free, no dropouts, darkest centroid (157 Hz), high band ≤0.02%, mono-compatible, noise bed free of resonances, loudness region, no repetition and slow variation. The data tests confirm Sleep's structural distinctness (narrowest pitch set, darkest high-cut, slowest chord changes, drone-led levels).

Still open: the conductor and scene evolution (ticket 04), the session-long darkening behaviour, the WAV excerpt and the human listening pass. Measured on the first balance pass: sub 18.3%, low 65.8%, low-mid 14.9%, mid 0.94%, centroid 157 Hz, loudness −27.8 LUFS. The sub share is above the 12% starting target and low-mid is below its range; both are recorded for the ear, not papered over.

**2026-11-28, tuning risk from the audio-engine session's measurement.** A tonal Layer's `movement` also sets its detuned pairs' beat rate, so low movement gives slower, *deeper* swells, not stillness. Foundation soloed and dry: about 4.2–4.6 dB level swing over 60 s at movement 0.03–0.12, 2.2 dB at 0.24, 2.4 dB at 0.6. At exactly 0 the pairs phase-lock and sum louder (foundation +2.6 dB, pad +4 dB); the pad shows the same pattern. Sleep's flagship sets `harmonic-pad.movement` to 0.15, inside the restless zone, and 0.3 on the other Layers. Before Sleep's listening pass: re-measure with the pad at about 0.25. Calm in Sleep should come from the modulation depth and rate scales (and, later, the movement macro, which scales route depth only), not from pushing Layer movement towards 0.

**2026-11-28, noise bed under the drone.** `organic-noise` 0.95 → 0.87 (Scenes scaled to keep their ±1 dB): the bed now measures −29.9 LUFS soloed against the drone's −28.4, matching "drone-led, noise bed second". Mix −24.8 LUFS, sub 20.2%, low-mid 11.5%, centroid 140 Hz (`mode-measurements.md`, second pass). Still open: loudness (waiting on a per-Soundscape output trim), sub share, the pad's movement at 0.15, the session curve, the WAV and the listening pass.

**2026-11-28, levelled at −20 LUFS.** `output.gainDb` (audio-engine `29ec275`) is set per flagship Preset: Deep Focus +2.4, Creative +2.7, Relax +2.4, Sleep +4.8 dB. Measured with the conductor, 180 s, seeds 1–3: every Mode is within −20.9 to −19.2 LUFS, with peaks −7.0 to −9.9 dBFS (limiter idle). The Mode tests now assert the design's −20 LUFS ±1.5 instead of the loose placeholder range.
Unticked on purpose: "no excess sub-bass" (sub 20.2% against the 12% target) and the rate comparison with Deep Focus (ticket 08).

**2026-11-28, "excess sub" was a measuring error.** The band checks' 12 Hz FFT bins put Sleep's 65.4 Hz fundamental mostly in the 58.6 Hz bin, so it read as 18–20% sub-bass. Band shares now use a 16384-point FFT (2.9 Hz bins), proven by a 65.41 Hz sine reading under 2% below 60 Hz. Sleep's real share below 60 Hz is 0.4–0.6% on seeds 1–3, inside the ≤ 12% cap; sweeping the drone's `sub` from 0.4 to 0 changes nothing measurable. The frequency-profile item is ticked on that evidence. Open for the ear: low-mid 10–17% and mid ~0.6% sit under their targets.

**2026-11-28, rate of change.** Not yet slower than Deep Focus: equal 30 s level-change rates over 600 s (1.56 / 1.57 dB/min, conductor off). Sleep's slow movement is its pad (soloed 2.12 dB/min, 5 dB spread), and the pad's movement Parameter doesn't fix it; see ticket 08's comments.

**2026-11-30, change-over-time measured (not resolved).** 15-minute renders, Seeds 1 and 2, 30 s windows (`variationOverTime`), every Mode:

| Mode | Level change (dB/min) | Centroid change (Hz/min) | Centroid | Repetition |
| --- | --- | --- | --- | --- |
| Deep Focus | 1.05, 1.50 | 38, 20 | 203, 192 Hz | 0.38, 0.21 |
| Creative | 1.52, 1.25 | 73, 77 | 350, 408 Hz | 0.16, 0.13 |
| Relax | 1.33, 2.01 | 54, 40 | 253, 248 Hz | 0.16, 0.13 |
| Sleep | 1.48, 1.69 | 18, 25 | 135, 147 Hz | 0.42, 0.35 |

Creative changes the most (its centroid moves 2–4× the others), and nothing repeats. **Sleep doesn't meet this ticket's rate requirement:** its level moves as fast as Creative's and faster than Deep Focus's, about 3× its own swell ceiling (0.5 dB/min). So the test this item asks for would fail, and isn't written to pass.

Where it comes from (Seed 1–2, 10 min): soloed, the harmonic pad moves 1.6–2.8 dB/min with a 3.6–5.2 dB spread; every other Layer stays under 0.5 dB/min. It isn't the movement macro (movement 0 is no better), not the Scenes' level changes (removing them: full mix 1.46–1.60 dB/min, unchanged), and not chord changes (chords held for 10 minutes: 0.93–2.70 dB/min, no better). The likeliest source is slow beating inside the sustained pad voices (each tone is two oscillators a fraction of a hertz apart), the coupling `audio-engine/13` describes. A fix changes the pad's character in every Mode, so it waits for listening: **does Sleep audibly breathe in level** (`renders/audition-sleep-*.wav`)? If it does, ticket 13 is the place to fix it; if it doesn't, the 30 s level measure is too strict for sustained low tones and the rate requirement should be restated.

**2026-11-30, later: not a defect, and resolved.** The owner listened to Sleep: "steady". The comparison above was wrong: Sleep's 0.5 dB/min is a ceiling on its swell walk, not on the whole mix's loudness, which has no exact equivalent. Perceptually weighted (K-weighted, 30 s windows), every Mode's output moves alike, 1.0–2.0 LU/min (about 0.5–1 LU between neighbouring windows), Sleep 1.48 and 1.55. So the rate requirement is tested where the design sets it: `src/engine/modes/evolution-by-mode.test.ts` checks that every Mode's brightness and swell walks move, and stay within their own ceilings over any minute; that Sleep's ceilings are the lowest and Creative's the highest; that output loudness changes under 3 LU/min in every Mode; that none repeats; and that Creative's spectrum moves the most.

Listening note so far: owner, 2026-11-30: Sleep sounds steady. A fuller listening note (and the WAV excerpt item) stays open.

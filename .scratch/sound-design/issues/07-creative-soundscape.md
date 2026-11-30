# 07: Creative flagship Soundscape

**What to build:** A Creative mode that is expansive, organic and exploratory. It has a wider harmonic palette (added seconds, sixths and ninths, a brighter colour) with more frequent but still gentle shifts. Two or three textures rotate in and out, with the richest modulation, the widest stereo movement and the shortest dwell times. It is led by the pads and textures. It must still sound atmospheric, not busy. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 04

**Status:** wontfix

- [x] Creative Mode definition and flagship preset, with all six aspects distinct in structure
- [x] Test (long render): peak, click, NaN and silence checks pass
- [x] Test: frequency profile is within Creative bounds, the brightest mode but still under the shared high-frequency cap
- [x] Test: no resonances; mono-compatible despite the wider stereo; loudness within tolerance of the common target
- [x] Test: the most change over time of any mode, but within its maximum rate; no repetition detected
- [ ] WAV excerpt and listening notes recorded

## Comments

**2026-11-27, in progress (not resolved).** The Creative Mode definition and flagship Preset exist as data (`src/engine/modes/catalogue.ts`) with an eight-ratio palette, four chord shapes, the widest stereo, richest modulation, the shortest dwell and five scenes with rotating texture mixes. `src/engine/modes/creative.test.ts` passes its initial eight checks on a 180 s seed-1 render: healthy, click-free, no dropouts, measurably brightest mode (centroid 394 Hz), high band far under the shared cap, mono-compatible, noise bed free of resonances, loudness region, no repetition and slow variation.

Still open: the conductor and scene evolution (ticket 04), the WAV excerpt and the human listening pass; re-measure after audio-engine ticket 07 lands because this mode uses texture events. First balance pass: sub 0.12%, low 47.9%, low-mid 42.3%, mid 9.6%, high 0.071%, centroid 394 Hz, loudness −27.0 LUFS. It is the only mode with substantial mid energy and is clearly structurally distinct; absolute brightness is below the starting target, and raising layer brightness by ~0.1 moved the centroid only ~15 Hz.

**2026-11-28, levelled at −20 LUFS.** `output.gainDb` (audio-engine `29ec275`) is set per flagship Preset: Deep Focus +2.4, Creative +2.7, Relax +2.4, Sleep +4.8 dB. Measured with the conductor, 180 s, seeds 1–3: every Mode is within −20.9 to −19.2 LUFS, with peaks −7.0 to −9.9 dBFS (limiter idle). The Mode tests now assert the design's −20 LUFS ±1.5 instead of the loose placeholder range.

**2026-11-28, rate of change.** Creative changes most at the 30 s scale (2.05 dB/min level, 27% relative centroid movement per minute, 180 s), but least at 6 s, where the other Modes' detuned-pair beating dominates (audio-engine ticket 13). "Most change of any Mode" stays unticked until the 6 s scale agrees; see ticket 08.

**2026-11-30, change over time measured.** See `05-sleep-soundscape.md`, comment of the same date, for the table across every Mode. Creative: the most change of any Mode (centroid 73 and 77 Hz/min, 2–4× the others), level 1.52 and 1.25 dB/min, no repetition (0.16, 0.13). The test isn't written yet: the cross-Mode rate ordering it would assert depends on the Sleep finding there.

**2026-11-30, later.** Tested in `src/engine/modes/evolution-by-mode.test.ts` (see `05-sleep-soundscape.md`, the later comment of the same date). The WAV excerpt and listening notes stay open.

**2026-11-30:** Creative was removed (ADR 0023, soundscape-library ticket 08). Its design sheet, data and tests are gone; see git history before that change.

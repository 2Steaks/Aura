# 06: Relax flagship Soundscape

**What to build:** A Relax mode that is warm, soft, spacious and slowly evolving. It uses added-ninth and major-sixth colours in the low mids, gentle highs, long reverb tails, soft airy textures and slow breathing movement, with no sudden transitions. It is led by the pads and atmospheric foundation. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 04

**Status:** ready-for-agent

- [x] Relax Mode definition and flagship preset, with all six aspects distinct in structure
- [x] Test (long render): peak, click, NaN and silence checks pass
- [x] Test: frequency profile is within Relax bounds, warm in the low mids with soft highs
- [x] Test: no resonances; mono-compatible; loudness within tolerance of the common target
- [x] Test: measurable but slow change over time; no repetition detected
- [ ] WAV excerpt and listening notes recorded

## Comments

**2026-11-27, in progress (not resolved).** The Relax Mode definition and flagship Preset exist as data (`src/engine/modes/catalogue.ts`) with added-ninth/major-sixth colour, low-mid warmth, a long room and four scenes. `src/engine/modes/relax.test.ts` passes its initial eight checks on a 180 s seed-1 render: healthy, click-free, no dropouts, warm profile, mono-compatible, noise bed free of resonances, loudness region, no repetition and slow variation. The data tests confirm the structural difference from the other modes.

Still open: the conductor and scene evolution (ticket 04), the WAV excerpt and the human listening pass; the numbers must be re-measured after audio-engine ticket 07 lands because this mode schedules texture events. First balance pass: sub 1.8%, low 66.4%, low-mid 30.5%, mid 1.3%, centroid 246 Hz, loudness −26.5 LUFS. Warmer and lower than the starting targets, with a very gentle top; whether the low-mid weight is warmth or mud is an open listening question.

**2026-11-28, levelled at −20 LUFS.** `output.gainDb` (audio-engine `29ec275`) is set per flagship Preset: Deep Focus +2.4, Creative +2.7, Relax +2.4, Sleep +4.8 dB. Measured with the conductor, 180 s, seeds 1–3: every Mode is within −20.9 to −19.2 LUFS, with peaks −7.0 to −9.9 dBFS (limiter idle). The Mode tests now assert the design's −20 LUFS ±1.5 instead of the loose placeholder range.

**2026-11-30, change over time measured.** See `05-sleep-soundscape.md`, comment of the same date, for the table across every Mode. Relax: level 1.33 and 2.01 dB/min, centroid 54 and 40 Hz/min, no repetition (0.16, 0.13). The test isn't written yet: the cross-Mode rate ordering it would assert depends on the Sleep finding there.

**2026-11-30, later.** Tested in `src/engine/modes/evolution-by-mode.test.ts` (see `05-sleep-soundscape.md`, the later comment of the same date). The WAV excerpt and listening notes stay open.

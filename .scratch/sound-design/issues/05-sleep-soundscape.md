# 05: Sleep flagship Soundscape

**What to build:** A Sleep mode that is minimal, deep, low-stimulation and fine to leave playing all night. Its harmony is mostly root, fifth and octave in a very low register, with very sparse pitched content over a soft, low noise bed. It has the slowest, shallowest modulation, the longest scene dwell times and the darkest top end. It is drone-led. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Sleep Mode definition and flagship preset, with all six aspects distinct from Deep Focus in structure
- [ ] Test (long render, several minutes or more): peak, click, NaN and silence checks pass
- [ ] Test: frequency profile is within Sleep bounds, the darkest of all modes; no excess sub-bass despite the low register
- [ ] Test: no resonances; mono-compatible; loudness within tolerance of the common target
- [ ] Test: change over time stays below Sleep's maximum rate, which is lower than Deep Focus's; no repetition detected
- [ ] WAV excerpt and listening notes recorded

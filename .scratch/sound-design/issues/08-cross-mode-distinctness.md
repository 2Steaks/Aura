# 08: Cross-mode distinctness and matched loudness

**What to build:** Proof that the four modes really are four environments, not one patch with different settings, and that switching between them doesn't change the volume. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** ready-for-agent

- [ ] Test: every pair of modes is separated by at least a minimum distance on a combined set of measures (brightness, frequency balance, modulation rate, stereo width, event density)
- [ ] Test: brightness order holds: Creative > Deep Focus ≈ Relax > Sleep
- [ ] Test: all four modes are within tolerance of the common integrated-loudness target
- [ ] Gain staging adjusted where needed so the limiter stays mostly inactive in every mode

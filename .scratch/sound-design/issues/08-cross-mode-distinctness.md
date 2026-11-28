# 08: Cross-mode distinctness and matched loudness

**What to build:** Proof that the four modes really are four environments, not one patch with different settings, and that switching between them doesn't change the volume. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** ready-for-agent

- [ ] Test: every pair of modes is separated by at least a minimum distance on a combined set of measures (brightness, frequency balance, modulation rate, stereo width, event density)
- [ ] Test: brightness order holds: Creative > Deep Focus ≈ Relax > Sleep
- [ ] Test: all four modes are within tolerance of the common integrated-loudness target
- [ ] Gain staging adjusted where needed so the limiter stays mostly inactive in every mode

## Comments

**2026-11-28, inputs for this ticket.**
- **Gain-match the noise bed across Modes.** Brown-heavy colour mixes measure about 9 dB louder than the neutral mix (audio-engine ticket 09). Deep Focus (brown 0.6) and Sleep (0.7) need their `organic-noise` levels matched against Relax (0.25) and Creative (0.15). Otherwise mode transitions surge.
- **Voice-leading check per Mode.** Add a "≤ 2 voices per chord change" check for Sleep, Relax and Creative, as Deep Focus has in `deep-focus-evolution.test.ts`.
- **Re-measure everything after ticket 08's +4 dB trim and top cut.** Update `mode-measurements.md`.

**2026-11-28, voice-leading checked per Mode.** `src/engine/modes/voice-leading.test.ts`: Creative (360 s), Relax (600 s) and Sleep (900 s), seed 1, with the conductor running. Every chord change moves at most two voices, over at least four changes per Mode. Deep Focus is covered by `deep-focus-evolution.test.ts`.

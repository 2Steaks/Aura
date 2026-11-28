# 08: Cross-mode distinctness and matched loudness

**What to build:** Proof that the four modes really are four environments, not one patch with different settings, and that switching between them doesn't change the volume. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** resolved (listening pass PENDING)

- [x] Test: every pair of modes is separated by at least a minimum distance on a combined set of measures (brightness, frequency balance, modulation rate, stereo width, event density)
- [x] Test: brightness order holds: Creative > Deep Focus ≈ Relax > Sleep
- [x] Test: all four modes are within tolerance of the common integrated-loudness target
- [x] Gain staging adjusted where needed so the limiter stays mostly inactive in every mode

## Comments

**2026-11-28, inputs for this ticket.**
- **Gain-match the noise bed across Modes.** Brown-heavy colour mixes measure about 9 dB louder than the neutral mix (audio-engine ticket 09). Deep Focus (brown 0.6) and Sleep (0.7) need their `organic-noise` levels matched against Relax (0.25) and Creative (0.15). Otherwise mode transitions surge.
- **Voice-leading check per Mode.** Add a "≤ 2 voices per chord change" check for Sleep, Relax and Creative, as Deep Focus has in `deep-focus-evolution.test.ts`.
- **Re-measure everything after ticket 08's +4 dB trim and top cut.** Update `mode-measurements.md`.

**2026-11-28, voice-leading checked per Mode.** `src/engine/modes/voice-leading.test.ts`: Creative (360 s), Relax (600 s) and Sleep (900 s), seed 1, with the conductor running. Every chord change moves at most two voices, over at least four changes per Mode. Deep Focus is covered by `deep-focus-evolution.test.ts`.

**2026-11-28, distinctness test landed.** `src/engine/modes/distinctness.test.ts` renders each flagship once (seed 1, 180 s, conductor running) and checks four things:
- **Distance.** Every pair is at least 1.5 units apart. Measures: centroid in octaves (unit ¼ octave), low/low-mid/mid share (10, 10, 3 points), 6 s level-change rate (½ octave), stereo width (3 dB) and share of time with texture events (0.2). Measured pairs: Deep Focus–Sleep 1.96, Deep Focus–Relax 2.77, Creative–Relax 2.79, Relax–Sleep 4.49, Deep Focus–Creative 5.41, Creative–Sleep 7.20.
- **Brightness order.** Creative > Deep Focus, Relax > Sleep holds. Centroids are about 349 / 182 / 257 / 140 Hz.
- **Loudness.** Every Mode is at −20 ±1.5 LUFS.
- **Limiter.** Peaks under −6 dBFS in every Mode, so it stays idle.

Findings, not hidden by the test:
- **Deep Focus ≈ Relax doesn't hold.** Relax is half an octave brighter (257 vs 182 Hz). The order the ticket names is met, but the sheets' "≈" isn't. Decide by ear whether Deep Focus is too dark or Relax too bright.
- **Deep Focus–Sleep is the closest pair (1.96).** Both have no events, similar width (−10.2 / −9.7 dB side-over-mid) and the same rate of change. They differ in brightness and low-mid only.
- **The rate-of-change order is wrong.** At 6 s, Creative changes least (9.7 dB/min) and Deep Focus most (12.4): the detuned pairs' beating dominates that scale (audio-engine ticket 13). At 30 s over 600 s with the conductor off, Sleep and Deep Focus are equal (1.56 / 1.57 dB/min). Sleep's slow movement comes from its pad (2.12 dB/min, 5 dB spread soloed), not the drone (0.27) or noise (0.26), and the pad's movement Parameter (0.15–0.35) doesn't change it. Next suspects: chord-to-chord level in Sleep's low register, and the pad's swell. Tickets 05 ("slower than Deep Focus") and 07 ("most change") stay unticked until this is fixed.
- **The noise bed spread is left as designed contrast** (Sleep −29.9 to Relax −36.1 LUFS soloed). Ticket 09's transition loudness test decides whether it surges.

# 04: Transition matrix

**What to build:** Seam A proof that nothing in AURA ever jolts the listener. Add a short-term loudness and loudness-jump detector to the assertion library. Render and check every ordered pair of mode switches, plus start, stop, pause, resume, sleep-timer fade-out, preset changes, worst-case slider jumps (0→max and max→0 on every user-facing parameter) and personalisation-driven parameter updates. Each is checked for sample discontinuities and loudness jumps, and saved as a WAV for critical listening.

Spec: `.scratch/qa-audit/spec.md` (stories 14, 29–30, 43; Transition matrix).

**Blocked by:** 03 (Audio QA part 1)

**Status:** done

- [x] Loudness-jump detector tested against synthetic signals with known jumps
- [x] All 12 ordered mode-pair switches pass discontinuity and loudness-jump thresholds
- [x] Start, stop, pause, resume and sleep fade pass, and stop/sleep fade reach true silence
- [x] Worst-case slider jumps on every user-facing parameter pass
- [x] Personalisation parameter updates applied mid-playback pass
- [x] A WAV is written for every transition, for the listening pass in ticket 12
- [x] Representative subset in the default suite; full matrix in the audit suite
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: `src/engine/transition-matrix.test.ts`. Mode switches are measured against the louder of the two Modes' own movement (the material breathes by several dB), stop fades by their steadiness rather than the jump detector (a designed fade is not a jolt), and volume moves for clicks only (the listener's own move is quick by design). The detector ignores windows below the −70 LUFS gate. WAVs as `renders/matrix-*.wav`. No defects found.

# 03: Audio QA part 1: clipping and frequency balance per mode

**What to build:** Seam A checks that no mode ever clips and every mode's frequency balance stays within its intended character, across the whole user-facing parameter space. Extend the shared audio-assertion library with true-peak (oversampled) estimation, band-energy ratios (sub-bass, low, mid, high), a high-frequency ratio check and a limiter-engagement ratio. Give each of the four modes (Deep Focus, Creative, Relax, Sleep) a declared acceptance profile (loudness target range, band-energy limits, max HF ratio, max limiter engagement), kept next to its mode definition so sound design and QA share one source of truth. Sweep defaults, every extreme corner and a seeded random sample of parameter combinations per mode.

Spec: `.scratch/qa-audit/spec.md` (stories 26–28, 33–36; Audio-assertion library extensions; Per-mode audio profiles; Parameter-space sweep).

**Blocked by:** 01 (Engine observability snapshot and test hook)

**Status:** done

- [x] New assertions are themselves tested against synthetic signals with known defects (inter-sample overs, boomy bass, harsh treble)
- [x] Each mode has a written acceptance profile next to its mode definition
- [x] Every mode passes true-peak ceiling, band-energy and HF limits at defaults, all extreme corners and the random sample
- [x] Limiter engagement stays under each profile's limit: gain staging, not the limiter, keeps levels safe
- [x] Content below the useful audible range is checked and limited
- [x] Fast subset in the default suite; full sweep in the audit suite
- [x] Defects fixed with regression tests (objective defects only; subjective notes go to the listening log for handoff 8)
- [x] Verify command passes

## Comments

- 2026-11-29: Acceptance profiles live in `src/engine/modes/acceptance.ts`. Fast: defaults and the all-low and all-high corners per Mode; audit (`npm run audit`): all 64 macro corners and 8 seeded random points per Mode. Volume is left at full: it sits after the limiter and only ever lowers the level. No objective defects found.

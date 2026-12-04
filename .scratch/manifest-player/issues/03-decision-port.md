# 03: The decision port (continuous recorded layers)

**Status:** resolved

**Blocked by:** 01, 02

`src/engine/manifest/plan.ts`: given a manifest, its catalogue subset (asset frame counts at the manifest's rate, segments) and a time range, produce the same plan as Python.

- [x] Automation (`build_automation`, `Automation.value`, `_shape`): `gain_db` by phase, wrapping per cycle for endless pieces.
- [x] Segment `i` per layer (`SEGMENT_S` 60, `SEGMENT_XFADE_S` 10): asset `i % n`, region choice, sequential steps (`_seq_steps`) and contiguity (`_seq_contiguous`), random offset with the five-back avoidance loop (`_rec_offset`, 20 tries), the short-take loop case.
- [x] Drift: period from `rng_for(seed, lid, "drift-period")`, points from `rng_for(seed, lid, "drift", k)`, the cosine interpolation.
- [x] Placement azimuth from `rng_for(seed, lid, "placement")` (unused at width 1, but drawn for parity).
- [x] Conformance test: every field of every fixture equal (floats to 1e-9).
- [x] Every value in frames at the manifest's sample rate; never derived from a decoded buffer (ADR 0027, MP3 delay).

## Comments

**2026-12-04, done.** `src/engine/manifest/plan.ts`: `ManifestDecisions` (segment plan, recording choice with the five-back avoidance, sequential steps and contiguity, short-take loops, regions, drift period/points/`driftAt`, placement, `gainDb` wrapping per cycle), `buildAutomation`, source resolution (`findAssets`, `resolveLayer`: catalogue order, requirements, best-rated first, fallbacks, hybrid components) and `plan()`, which returns `soundscape-plan/1` without `rms_gain`. `plan.test.ts` reproduces all 16 fixture plans exactly (no tolerance needed) and fails when a decision is broken on purpose (avoidance stream, contiguity). Ticket 02's fixtures gained the manifests, catalogue subsets with frame counts, and a coverage manifest (`tools/manifest-player/coverage.manifest.json`, not a piece) for the paths Rainfall and Woodland Endless never take: short-take loops, region rotation, a sequential take inside a region, tag search, hybrid and fallback sources, unresolvable layers, a fixed duration, an exponential ramp and a zero-length one.

For the import (ticket 05): asset order is the catalogue's, not the manifest's `asset_ids` order (Rainfall pins fs-554674 first but plays fs-849219 first), so the imported catalogue subset must keep catalogue order. Each entry needs `frames` at the manifest's rate as `resample_poly` produces them.

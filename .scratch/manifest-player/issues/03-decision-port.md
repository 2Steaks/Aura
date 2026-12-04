# 03: The decision port (continuous recorded layers)

**Status:** ready-for-agent

**Blocked by:** 01, 02

`src/engine/manifest/plan.ts`: given a manifest, its catalogue subset (asset frame counts at the manifest's rate, segments) and a time range, produce the same plan as Python.

- [ ] Automation (`build_automation`, `Automation.value`, `_shape`): `gain_db` by phase, wrapping per cycle for endless pieces.
- [ ] Segment `i` per layer (`SEGMENT_S` 60, `SEGMENT_XFADE_S` 10): asset `i % n`, region choice, sequential steps (`_seq_steps`) and contiguity (`_seq_contiguous`), random offset with the five-back avoidance loop (`_rec_offset`, 20 tries), the short-take loop case.
- [ ] Drift: period from `rng_for(seed, lid, "drift-period")`, points from `rng_for(seed, lid, "drift", k)`, the cosine interpolation.
- [ ] Placement azimuth from `rng_for(seed, lid, "placement")` (unused at width 1, but drawn for parity).
- [ ] Conformance test: every field of every fixture equal (floats to 1e-9).
- [ ] Every value in frames at the manifest's sample rate; never derived from a decoded buffer (ADR 0027, MP3 delay).

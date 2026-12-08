# 01: The pre-master render tap and the 900 s bed render

**Status:** resolved (2026-12-08)

**Blocked by:** the device gate (spec: ADR 0031)

- [x] Add a test-only pre-master tap to `createEngineWithDrive` (`src/engine/engine.ts`): an optional `tap` node connected from `windDownGain`; render with `engine.setVolume(0)` so the master output is silent and the tap is the only sound.
- [x] `src/engine/bed-render.test.ts`: load worklets, `qualityTier: 'reduced'`, Seed 1, `setMode('deep-focus', 'deep-focus.soft-noise')`, render 905 s, trim the start fade-in, write `renders/bed-deep-focus.soft-noise.wav` via `saveRender`.
- [x] Measure: loudness/peak/centroid/band shares, render duration, and the 900 s loop seam; document in the ticket.
- [x] Add `npm run render-bed` (a small script that runs the test with `AURA_WRITE_RENDERS=1`).

## Comments

**2026-12-08, the bed renders and encodes.** `npm run render-bed` rendered 906 s at the reduced tier in 122 s and wrote `renders/bed-deep-focus.soft-noise.wav` (900 s after the start fade-in). Measurements (pre-master, Seed 1): −29.2 LUFS, true peak −16.8 dBFS, centroid 470 Hz, bands sub 1.6% / low 38.8% / low-mid 45.8% / mid 13.6% / high 0.3% — the same shape as the 15-minute live audition (centroid 457 Hz). `npm run encode-bed -- deep-focus.soft-noise` wrote 30 chunks, 18.6 MB, to `public/beds/deep-focus.soft-noise/` (gitignored) and `src/engine/beds/deep-focus.soft-noise/bed.json` + `files.json`. The loop seam, periodicity and A/B are ticket 05.

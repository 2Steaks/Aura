# 01: Engine observability snapshot and test hook

**What to build:** Prefactor so both test seams can see what the engine is really doing without reaching into its internals. The facade's read-only state snapshot exposes limiter gain reduction, the active node/voice count and the current effective value of every user-facing parameter (after smoothing, clamping and personalisation nudges). The app surfaces the snapshot through the existing UI adapter, plus a test-only hook enabled only in test builds and absent from the production bundle.

Spec: `.scratch/qa-audit/spec.md` (Implementation Decisions → Engine observability for tests).

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Snapshot reports limiter gain reduction, active node/voice count and effective parameter values
- [x] A Seam A test changes a parameter via the facade and sees the effective value converge in the snapshot after the smoothing time
- [x] A Seam A test drives the output hard enough to engage the limiter and sees gain reduction reported, and sees none at defaults
- [x] Node count returns to its baseline after stop and dispose
- [x] Test hook is reachable in a test build and verifiably absent from the production build output
- [x] No existing facade members change behaviour; the existing tests still pass
- [x] Verify command passes

## Comments

- 2026-11-29: "Effective value of every user-facing parameter": the volume and Layer levels are read from the graph (`observed`); the macros as heard, including the personal lean, were already `appliedMacros`, and Parameters are `parameters` (macros act on top of them, so their composed values live in the Layers and aren't one number per Parameter). The voice and node count is the existing `events` block; whole-graph node counts stay in `performance.test.ts`'s instrumentation. The hook is built into `dist-e2e` only.

# 10: Audio lifecycle (automated)

**What to build:** Automated proof, as far as browsers allow, that AURA recovers from interruptions and never lies about its state. At Seam A: the engine's lifecycle state machine handles suspend, resume, interrupted and dispose transitions with smooth audio on resume. At Seam B: forcing context suspension, hiding and showing the page, and simulating interruption leave the UI and the engine in agreement, and resuming plays again from a user gesture where required. Everything automation can't simulate honestly goes into the manual checklist in ticket 12.

Spec: `.scratch/qa-audit/spec.md` (stories 45–49).

**Blocked by:** 01 (Engine observability snapshot and test hook), 02 (Playwright tracer against the production build)

**Status:** done

- [x] Seam A: suspend → resume produces no discontinuity or loudness jump on resume
- [x] Seam A: dispose during any lifecycle state releases all nodes
- [x] Seam B: forced suspension is reflected in the UI within a defined time, in all three engines
- [x] Seam B: page hide/show and simulated interruption leave UI and engine in agreement
- [x] Seam B: resume path works, including re-unlock by gesture where the engine requires it
- [x] List of behaviours that can't be automated handed to ticket 12
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: The e2e suspends the real context through an init script that keeps a handle on it. Re-unlock by a real gesture is exercised in Chromium and Firefox; WebKit taps are dispatched (Playwright's WebKit mouse reaches no page here). The device-only behaviours are listed in the status row for ticket 12. No defects found.

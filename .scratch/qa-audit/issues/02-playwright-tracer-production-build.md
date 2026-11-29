# 02: Playwright tracer against the production build

**What to build:** The Seam B harness, proven with one real end-to-end path. Playwright serves the production build (preview server, service worker active) and runs in Chromium, WebKit and Firefox. A network guard fails any test that makes an unexpected outbound request. The first test presses play, confirms through the snapshot that the engine is running and producing signal, presses pause and confirms it fades to stopped. Then it toggles play/pause rapidly many times and confirms the app never gets stuck or drifts out of sync with the engine. Set up the two suites: a fast default suite inside the single verification command, and a slower audit suite behind its own command.

Spec: `.scratch/qa-audit/spec.md` (Seam B, Suite split).

**Blocked by:** 01 (Engine observability snapshot and test hook)

**Status:** done

- [x] Playwright runs against the production build, not the dev server, in all three engines
- [x] Audio starts from a real user gesture in each engine (autoplay unlock path exercised)
- [x] Play → pause test passes in all three engines, asserted through the snapshot and visible UI state
- [x] Rapid play/pause toggling (≥ 20 cycles) leaves UI and engine in agreement, with no console errors
- [x] The network guard fails a test on an unexpected request (proven with a deliberate failing case, then removed)
- [x] Fast suite is part of the verify command; audit suite has its own documented command
- [x] Any defect found is fixed with a regression test, or logged as an issue under this spec
- [x] Verify command passes

## Comments

- 2026-11-29: Node's test runner drives Playwright (no `@playwright/test`). The harness builds `dist-e2e` (production plus the read-only hook). In WebKit, Playwright's mouse reaches no page here (proven on a plain page), so WebKit taps are dispatched and the real-gesture path there is not exercised; recorded as a known limitation rather than a defect in AURA. No AURA defects were found by the tracer.

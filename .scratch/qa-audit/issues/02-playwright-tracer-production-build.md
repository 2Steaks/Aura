# 02: Playwright tracer against the production build

**What to build:** The Seam B harness, proven with one real end-to-end path. Playwright serves the production build (preview server, service worker active) and runs in Chromium, WebKit and Firefox. A network guard fails any test that makes an unexpected outbound request. The first test presses play, confirms through the snapshot that the engine is running and producing signal, presses pause and confirms it fades to stopped. Then it toggles play/pause rapidly many times and confirms the app never gets stuck or drifts out of sync with the engine. Set up the two suites: a fast default suite inside the single verification command, and a slower audit suite behind its own command.

Spec: `.scratch/qa-audit/spec.md` (Seam B, Suite split).

**Blocked by:** 01 (Engine observability snapshot and test hook)

**Status:** ready-for-agent

- [ ] Playwright runs against the production build, not the dev server, in all three engines
- [ ] Audio starts from a real user gesture in each engine (autoplay unlock path exercised)
- [ ] Play → pause test passes in all three engines, asserted through the snapshot and visible UI state
- [ ] Rapid play/pause toggling (≥ 20 cycles) leaves UI and engine in agreement, with no console errors
- [ ] The network guard fails a test on an unexpected request (proven with a deliberate failing case, then removed)
- [ ] Fast suite is part of the verify command; audit suite has its own documented command
- [ ] Any defect found is fixed with a regression test, or logged as an issue under this spec
- [ ] Verify command passes

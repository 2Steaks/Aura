# 11: Performance and resources

**What to build:** Measured, budgeted performance across audio, rendering, memory, battery and loading, with optimisations proven by numbers. Measure audio processing cost per mode (in-browser processing load or render-quantum timing where exposed, otherwise the offline render-speed ratio) against the architecture document's performance budget, setting budgets where they're missing. A long-session test (many mode switches and play/pause cycles) shows node count, heap and listeners stay stable at both seams. Visualisation frame time is measured under CPU throttling. Bundle size, first load and time-to-first-sound are measured on the production build. Battery behaviour: the visualisation pauses when the document is hidden and reduces its frame rate under reduced motion, and silent, inactive layers are pruned from the audio graph. Every optimisation records before/after numbers and is checked so it doesn't degrade sound (the audio QA suites still pass).

Spec: `.scratch/qa-audit/spec.md` (stories 66–75; Performance measurement; Battery behaviour).

**Blocked by:** 01 (Engine observability snapshot and test hook), 02 (Playwright tracer against the production build)

**Status:** done (one item deferred)

- [x] Audio cost per mode measured and within budget (budgets written into the architecture document)
- [x] Long-session leak test passes: node count, heap and listener count return to baseline within tolerance
- [x] Visualisation frame time under throttling within budget
- [x] Bundle size, first load and time-to-first-sound measured and within budget
- [x] Visualisation pauses when hidden and throttles under reduced motion (asserted at Seam B)
- [ ] Inactive silent layers verifiably pruned (snapshot node count drops)
- [x] Performance baseline document with before/after for every optimisation
- [x] Audio QA suites (03–05) still pass after optimisations
- [x] Verify command passes

## Comments

- 2026-11-29: Everything is within budget, so there were no optimisations and no before/after. Muted Layers are not pruned: they keep running at zero gain so unmuting is seamless; deferred to known limitations with the reasoning in `docs/performance-baseline.md`. The browser measures are in the audit suite (`e2e/audit/performance.audit.ts`, run by `npm run audit`).

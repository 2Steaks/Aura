# 11: Performance and resources

**What to build:** Measured, budgeted performance across audio, rendering, memory, battery and loading, with optimisations proven by numbers. Measure audio processing cost per mode (in-browser processing load or render-quantum timing where exposed, otherwise the offline render-speed ratio) against the architecture document's performance budget, setting budgets where they're missing. A long-session test (many mode switches and play/pause cycles) shows node count, heap and listeners stay stable at both seams. Visualisation frame time is measured under CPU throttling. Bundle size, first load and time-to-first-sound are measured on the production build. Battery behaviour: the visualisation pauses when the document is hidden and reduces its frame rate under reduced motion, and silent, inactive layers are pruned from the audio graph. Every optimisation records before/after numbers and is checked so it doesn't degrade sound (the audio QA suites still pass).

Spec: `.scratch/qa-audit/spec.md` (stories 66–75; Performance measurement; Battery behaviour).

**Blocked by:** 01 (Engine observability snapshot and test hook), 02 (Playwright tracer against the production build)

**Status:** ready-for-agent

- [ ] Audio cost per mode measured and within budget (budgets written into the architecture document)
- [ ] Long-session leak test passes: node count, heap and listener count return to baseline within tolerance
- [ ] Visualisation frame time under throttling within budget
- [ ] Bundle size, first load and time-to-first-sound measured and within budget
- [ ] Visualisation pauses when hidden and throttles under reduced motion (asserted at Seam B)
- [ ] Inactive silent layers verifiably pruned (snapshot node count drops)
- [ ] Performance baseline document with before/after for every optimisation
- [ ] Audio QA suites (03–05) still pass after optimisations
- [ ] Verify command passes

# 10: Quality tiers and performance measurement

**What to build:** The engine runs efficiently and degrades gracefully. A quality tier (full, reduced), selectable through the facade, reduces pad voices, texture density and reverb length so low-powered devices stay clean instead of crackling. Per-layer voice and node budgets are enforced. Performance is measured and recorded, not assumed.

**Blocked by:** 08

**Status:** ready-for-agent

- [ ] Quality tier facade parameter (full, reduced); active tier in the state snapshot; demo view toggle
- [ ] Reduced tier lowers pad voice count, texture density and reverb length
- [ ] Per-layer voice and node budgets enforced from the soundscape's safe bounds
- [ ] Benchmark renders 60s through the facade at each tier and records the real-time factor; generous floor fails only severe regressions
- [ ] Test: reduced tier passes the same peak, click, NaN and spectral guardrails as full
- [ ] Test: tier switch while playing is click-free
- [ ] Live CPU measured manually in desktop Chrome and iPhone Safari at each tier
- [ ] Benchmark and live CPU results recorded in the development-status document
- [ ] Glossary: Quality tier

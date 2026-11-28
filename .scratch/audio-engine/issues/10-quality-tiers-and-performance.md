# 10: Quality tiers and performance measurement

**What to build:** The engine runs efficiently and degrades gracefully. A quality tier (full, reduced), selectable through the facade, reduces pad voices, texture density and reverb length so low-powered devices stay clean instead of crackling. Per-layer voice and node budgets are enforced. Performance is measured and recorded, not assumed.

**Blocked by:** 08

**Status:** implemented except the live CPU measurement (ready-for-human: needs desktop Chrome and an iPhone)

- [x] Quality tier facade parameter (full, reduced); active tier in the state snapshot; demo view toggle
- [x] Reduced tier lowers pad voice count, texture density and reverb length
- [x] Per-layer voice and node budgets enforced from the soundscape's safe bounds
- [x] Benchmark renders 60s through the facade at each tier and records the real-time factor; generous floor fails only severe regressions
- [x] Test: reduced tier passes the same peak, click, NaN and spectral guardrails as full
- [x] Test: tier switch while playing is click-free
- [ ] Live CPU measured manually in desktop Chrome and iPhone Safari at each tier
- [ ] Benchmark and live CPU results recorded (benchmark recorded; live CPU PENDING) in the development-status document
- [x] Glossary: Quality tier

## Comments

**2026-11-28, implemented (live CPU pending).**

- **Facade.** `setQualityTier` and `qualityTier` at creation; the snapshot reports the tier; the demo view has a toggle.
- **Reduced tier.** 6 pad voices, × 0.5 event rate, 2 events at once (1 tonal), room ≤ 2.5 s.
- **No clicks on a switch.** Each limit applies at a natural boundary: the next chord change, the next cue, the next start after silence.
- **Budgets.** Already enforced; the reduced tier lowers them further.
- **Benchmark.** 12.2× real time full, 15.2× reduced; the test floor is 2×.
- **Oscillators.** The reduced tier stays at ≤ 24.
- **Live CPU.** Not measured. It needs a person with desktop Chrome and an iPhone, using the DevTools WebAudio panel and Safari Web Inspector timelines, at each tier.
- Numbers are in the development status, "Quality tier findings".

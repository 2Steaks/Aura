# 03: Evidence model: weights, confidence, decay and contradiction

**What to build:** AURA's learning becomes gradual, stable and explainable. A single tap barely moves anything. A consistent pattern builds up a confident preference. Old evidence slowly fades so tastes can change, and contradictory feedback makes AURA less sure rather than swinging the sound back and forth. Preferences are learned per mode, with broad tendencies carrying gently across modes.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Signal weights, decay half-life (wall-clock), confidence curve, per-dimension caps and the global carry-over weight are named, documented constants with their reasoning recorded in the parameter documentation
- [ ] Profile is a pure, deterministic fold over the event log at a given clock time
- [ ] Final bias = learned direction × confidence × cap
- [ ] Per-mode profile is primary; a global profile contributes at reduced weight, mostly when a mode has little evidence of its own
- [ ] Shell shows confidence next to each dimension's bias
- [ ] Facade tests: a single event stays below a meaningful shift; repeated evidence builds up monotonically towards the cap; evidence decays over simulated weeks; alternating contradictory feedback lowers confidence and keeps the bias near zero; feedback in one mode leaves other modes' bias small and in the same direction; a flood of 10,000 identical events never exceeds the cap; the same log and clock give an identical result

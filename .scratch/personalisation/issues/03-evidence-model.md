# 03: Evidence model: weights, confidence, decay and contradiction

**What to build:** AURA's learning becomes gradual, stable and explainable. A single tap barely moves anything. A consistent pattern builds up a confident preference. Old evidence slowly fades so tastes can change, and contradictory feedback makes AURA less sure rather than swinging the sound back and forth. Preferences are learned per mode, with broad tendencies carrying gently across modes.

**Blocked by:** 01

**Status:** implemented (constants tuned by listening: PENDING)

- [x] Signal weights, decay half-life (wall-clock), confidence curve, per-dimension caps and the global carry-over weight are named, documented constants with their reasoning recorded in the parameter documentation
- [x] Profile is a pure, deterministic fold over the event log at a given clock time
- [x] Final bias = learned direction × confidence × cap
- [x] Per-mode profile is primary; a global profile contributes at reduced weight, mostly when a mode has little evidence of its own
- [x] Shell shows confidence next to each dimension's bias
- [x] Facade tests: a single event stays below a meaningful shift; repeated evidence builds up monotonically towards the cap; evidence decays over simulated weeks; alternating contradictory feedback lowers confidence and keeps the bias near zero; feedback in one mode leaves other modes' bias small and in the same direction; a flood of 10,000 identical events never exceeds the cap; the same log and clock give an identical result

## Comments

**2026-11-28, implemented.**

- **Code.** `src/personalisation/model.ts`.
- **The fold.** Decayed weighted votes. Agreement × certainty gives confidence; lean = sign × confidence × cap.
- **Carry-over.** The global profile carries at 0.3 × (1 − the Mode's own certainty).
- **Constants.** Documented with their reasoning and worked values in `docs/personalisation-model.md`.
- **Facade.** Gains `preference(mode)`: lean, confidence and evidence per dimension. The bias's narrowing is now the confidence.
- **Shell.** Shows the confidence.
- **Tests.** An in-memory store with the same port backs the 10,000-event flood test; the persistence tests stay on IndexedDB.

# 05: Parameter system and layer contract

**What to build:** A safe, consistent way to control sound. Every parameter has a typed safe range and default, out-of-range values are clamped, and every change is smoothed so it can never click. All future layers implement one layer contract, so handoff 2 can add layers without changing the facade.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Typed parameter definitions with safe ranges and defaults; values outside the range are clamped
- [ ] Facade exposes smoothed set layer level and set parameter
- [ ] Layer contract defined: connects to the master bus, exposes typed parameters, supports smoothed level, start/stop/dispose
- [ ] Facade exposes a read-only state snapshot (playing state, mode, layer levels, parameter values)
- [ ] Mode type covering Deep Focus, Creative, Relax, Sleep; set mode accepted by the facade (no sound-design differences yet)
- [ ] Seeded random source injectable into the engine; same seed gives an identical render
- [ ] Test: an instantaneous 0→1 jump on a level or parameter produces no discontinuity
- [ ] Test: out-of-range values are clamped (observable through the state snapshot and output level)
- [ ] Test: two renders with the same seed are sample-identical

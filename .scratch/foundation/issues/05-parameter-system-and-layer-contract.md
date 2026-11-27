# 05: Parameter system and layer contract

**What to build:** A safe, consistent way to control sound. Every parameter has a typed safe range and default, out-of-range values are clamped, and every change is smoothed so it can never click. All future layers implement one layer contract, so handoff 2 can add layers without changing the facade.

**Blocked by:** 03

**Status:** resolved

- [x] Typed parameter definitions with safe ranges and defaults; values outside the range are clamped
- [x] Facade exposes smoothed set layer level and set parameter
- [x] Layer contract defined: connects to the master bus, exposes typed parameters, supports smoothed level, start/stop/dispose
- [x] Facade exposes a read-only state snapshot (playing state, mode, layer levels, parameter values)
- [x] Mode type covering Deep Focus, Creative, Relax, Sleep; set mode accepted by the facade (no sound-design differences yet)
- [x] Seeded random source injectable into the engine; same seed gives an identical render
- [x] Test: an instantaneous 0→1 jump on a level or parameter produces no discontinuity
- [x] Test: out-of-range values are clamped (observable through the state snapshot and output level)
- [x] Test: two renders with the same seed are sample-identical

## Comments

**2026-11-27, reconciled.** The status was already `resolved`, but the checkboxes had never been ticked. Verified all items:

- Typed parameter definitions, safe ranges, defaults and clamping: `src/engine/params/`, tested in `src/engine/control.test.ts` ("start at their defaults and clamp to their safe range", "scales the layer audibly and clamps out-of-range values in the output").
- Smoothed `setLayerLevel` and `setParameter` on the facade (`src/engine/engine.ts`); click-free 0→1 and 1→0 jumps tested in `control.test.ts`.
- Layer contract in `src/engine/layers/layer.ts`; levels smoothed by an engine-owned gain.
- Read-only snapshot (`getState`) with playing state, mode, layer levels and parameter values; snapshot tests in `control.test.ts`.
- Mode vocabulary in `src/engine/modes/mode.ts`; `setMode` accepts all four modes and ignores unknown ones (`control.test.ts`).
- Seeded random source in `src/engine/random/`, injectable; same-seed renders are sample-identical and different seeds differ (`control.test.ts`).

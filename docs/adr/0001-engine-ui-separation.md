---
Status: accepted
---

# The audio engine is independent of React and the DOM, behind a single facade

The audio engine (`src/engine/`) imports nothing from React, react-dom or the rest of AURA, and the UI, personalisation and tests all reach it only through one facade (`createEngine` → start, stop, set mode, set layer level, set parameter, state snapshot, dispose). We decided this because the engine has to run identically live in the browser and inside offline renders in tests. Because React's render and effect scheduling is the wrong clock for audio, a UI defect must never be able to cause a click, a level jump or a dangling node.

## Considered options

- **Engine as React hooks/context** (nodes created in effects, parameters in React state). This is the most common pattern in web audio demos, and it was rejected. Strict-mode double effects create and tear down nodes twice. Engine lifetime gets tied to component lifetime. Offline testing would need a React renderer. And every parameter change would be routed through renders.
- **Engine as a class whose internals the UI may touch** (exposing nodes for visualisation or direct automation). Rejected because a single "just this once" reach-in is how smoothing and clamping get bypassed.

## Consequences

- The UI needs a thin adapter (`useEngine`, built on `useSyncExternalStore` once the facade gains `subscribe`) that turns the engine snapshot into React state.
- The boundary can't be enforced by TypeScript alone, because Web Audio types live in the DOM lib. It's enforced in `eslint.config.js` (`no-restricted-imports` for React, `no-restricted-globals` for `window`, `document`, `navigator` and the context constructors on `src/engine/**`) and by other modules importing only `src/engine/index.ts`.
- The visualisation reads parameter values and meter levels through a non-React accessor on its own animation frame, not through React state.

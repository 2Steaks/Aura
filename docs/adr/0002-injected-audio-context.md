---
Status: accepted
---

# The engine receives its audio context and random source; it never creates them

`createEngine` takes a `BaseAudioContext` (a live `AudioContext` in the app, an `OfflineAudioContext` in tests) and an optional seeded random source, and never constructs either itself. The point is that the code path tests exercise is exactly the one listeners hear. Offline renders are faster than real time and deterministic for a given seed, and the decision about *when* a live context may be created (inside a user gesture, for autoplay and iOS Safari) belongs to the composition root, not the engine.

## Considered options

- **Engine creates its own `AudioContext` lazily on `start()`.** Simpler for the app, but untestable offline, and it hides the gesture requirement inside the engine. Then the engine has to know about DOM events, and on iOS the `await` chain before creation can fall outside the gesture.
- **A test-only switch inside the engine** (`if (testMode) new OfflineAudioContext(...)`). Rejected: two code paths, and the tested one isn't the shipped one.

## Consequences

- The engine never closes the context in `dispose()`, because it didn't create it. The owner (the composition root, or the test) closes it.
- Behaviour that depends on wall-clock time (the control clock) needs two drivers behind one interface: a timer when live, and `OfflineAudioContext.suspend(t)` when offline. That cost is accepted, and it's what makes minutes of generative behaviour testable in seconds.
- Every generative choice must come from the injected random source. `Math.random` inside the engine counts as a bug.

---
Status: accepted
---

# Native nodes by default; an AudioWorklet for coloured noise, with a buffer fallback

**The rule.** Use native nodes (oscillators, biquads, convolver, delay, panner, gain) unless they make the sound worse. Use an AudioWorklet only where native nodes can't produce the sound well, and always ship a native fallback that sounds the same. The first and, so far, only worklet is the organic noise generator (`src/engine/noise/noise-processor.ts`). Native Web Audio has no noise source. The native alternative is a looping buffer, which repeats and, in brown noise especially, can expose its loop as a slow periodic "gust". The worklet produces endless, seeded, never-repeating pink and brown noise from the same generator code (`noise/colours.ts`) that the fallback uses.

**Loading.** `addModule` is asynchronous, but `start` must stay synchronous for iOS gesture rules. So loading is separate from engine creation: `loadEngineWorklets(context)` is exported from the engine. The composition root calls `resume()` in the tap, awaits the load (a few milliseconds, once per context), then creates and starts the engine. The engine never awaits anything. At creation it probes whether the processor can be constructed, and Layers fall back to native sources if it can't. `EngineOptions.disableWorklets` forces the fallback for tests. The snapshot's `worklets` field says which path is in use. Vite emits the processor as its own chunk (`?worker&url`).

**Fallback.** The fallback is 8 s stereo buffers per colour, generated from the same seeded generators, with the end crossfaded into the start so the loop has no seam. Under the Layer's slow filter and level movement, tests measure it at the worklet's level (within 1.5 dB) and colour (centroid within 10%). It loops every 8 s, which is the honest difference from the worklet. A listening pass decides whether that's ever audible.

## Considered options

- **Buffers only**: simpler, but loops. The spec asks for no audible repetition over hours, and noise is where a loop is easiest to hear.
- **A worklet for everything** (oscillators, filters, mixing): full control, but we'd own real-time DSP code for things native nodes already do well, and every processor adds a JavaScript callback on the audio thread (architecture §11 caps them at 4).
- **Loading the worklet inside `createEngine`, upgrading mid-sound when ready**: keeps the app simpler, but the switch time would depend on module-load timing, making offline renders non-reproducible.

## Consequences

- **Reproducibility with a worklet active is to the float-rounding level, not to the sample.** In Chromium's offline render, two runs with the noise worklet active differ by up to about 1.5e-6 (−116 dBFS). Even the first non-zero output sample moves by one between runs, which points at how Chromium threads offline rendering when a worklet is present rather than at the generators, which are pure and seeded. The fallback path is exactly reproducible, and every other reproducibility test runs on it. The worklet path is tested to within −100 dBFS. This is inaudible, but it means "same Seed, same render" holds exactly only with `disableWorklets`.
- Tests that don't call `loadEngineWorklets` hear the fallback. The noise tests cover both paths.

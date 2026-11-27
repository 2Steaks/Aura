---
Status: accepted
---

# Native Web Audio first, AudioWorklet where needed, Tone.js only by recorded exception

The engine is built on native Web Audio nodes by default. An AudioWorklet is used only for DSP that native nodes can't do well, such as evolving coloured noise, audio-rate stateful generators, metering and possibly a look-ahead limiter. Tone.js isn't used in the foundation. It may be introduced later for a specific job only if the [dependency strategy](../dependency-strategy.md) records a concrete, quality-relevant benefit, shows that it runs on our injected context (live and offline) without owning its own context or transport, and states its bundle cost. The brief allows Tone.js "where beneficial". AURA's sound is slow parametric drift and long crossfades rather than sequenced notes, so Tone's central Transport abstraction adds little. Meanwhile its wrapped signals sit between us and the `AudioParam` smoothing and clamping that the click-free guarantee depends on.

## Consequences

- We write and test our own envelopes, LFO wiring, voice handling and effect sends. Each one is small on native nodes.
- If someone proposes Tone.js later, the bar is the four-point justification in the dependency strategy, not convenience.

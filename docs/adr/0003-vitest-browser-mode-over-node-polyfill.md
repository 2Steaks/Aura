---
Status: accepted
---

# Engine tests run in real Chromium via Vitest browser mode, not on a Node Web Audio polyfill

Engine and audio tests run through Vitest browser mode with the Playwright provider in Chromium, rendering on the browser's own `OfflineAudioContext`. AURA's tests assert on rendered samples (clicks, peaks, spectral balance, fade shapes), so they're only meaningful if the samples come from a real, spec-conformant Web Audio implementation, including AudioWorklet, `DynamicsCompressorNode` and automation-curve behaviour.

## Considered options

- **Node with a Web Audio polyfill** (`node-web-audio-api`, `web-audio-test-api` and similar). Faster to start and needs no browser download. Rejected for the main suite because its node implementations, automation timing and compressor behaviour can drift from browsers, and AudioWorklet support is partial or missing. A test that passes on the polyfill and clicks in Chrome is worse than no test.
- **Jest with jsdom.** jsdom has no Web Audio at all, so it would reduce to the polyfill option plus a separate transform pipeline from Vite.
- **Playwright end-to-end tests only.** Real browser, but it drives the UI rather than the facade, it's slower, and it's awkward for sample-level assertions. Handoff 7 may add a few for lifecycle flows.

## Consequences

- Tests need Playwright's Chromium installed locally and in any CI, and test start-up is slower than pure Node.
- The automated suite verifies engine logic and Chromium's rendering. Safari's and Firefox's actual sound (their compressors in particular differ) is verified by listening on real devices in handoff 7, not assumed from these tests.
- Pure logic with no audio (the personalisation model, storage mappers) can still run in the same browser runner. There's no need for a second test environment unless speed becomes a real problem.

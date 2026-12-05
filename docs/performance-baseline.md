# Performance baseline

Measured 2026-11-29 (QA, handoff 7, ticket 11) on the development machine (Apple silicon, macOS 26), headless Chromium under Playwright unless stated. These are the numbers handoff 8 compares against. Live CPU on an iPhone is still unmeasured (audio-engine ticket 10, local-first ticket 12).

## Budgets and results

| Measure | Budget | Result | Evidence |
| --- | --- | --- | --- |
| Time from tap to audible sound (output above −70 dBFS) | < 1500 ms | 299 ms | `e2e/audit/performance.audit.ts` |
| Live audio nodes per Mode, at its busiest (Intensity, Texture, Density at 1) | ≤ 300 (275 before the Pulse Layer and the nature bus were combined, 2026-11-30) | Deep Focus 204, Creative 221, Relax 215, Sleep 210 | `src/engine/modes/cost.test.ts` (with sounding-oscillator, LFO and convolver budgets from architecture §11) |
| Offline render speed per Mode | faster than real time | 13.0–13.6× real time | `src/engine/modes/cost.test.ts` (recorded, machine-dependent) |
| Reduced tier render speed | faster than real time | 15.2× (audio-engine ticket 10) | `src/engine/quality.test.ts` |
| Live graph CPU, default Soundscape, worklets loaded (2026-11-29, ADR 0020) | — | full 9.0%, reduced as it was 7.7%, reduced with the algorithmic room and one panner per pad voice 6.5% of one desktop core | 60 s offline renders, configurations interleaved, best of four (a scratch profile, not a committed test; method in ADR 0020) |
| Main-thread frame cadence with the visualisation running, CPU throttled 4× | median < 50 ms | 16.7 ms, still sounding | `e2e/audit/performance.audit.ts` (measures the page's frame cadence, not the GPU's draw time) |
| Visualisation frames while hidden | none | 0 frames in 1 s | `e2e/audit/performance.audit.ts` |
| JS heap over 30 play/pause and Mode cycles | growth < 8 MB | 4.3 → 5.4 MB | `e2e/audit/performance.audit.ts` |
| DOM event listeners over the same cycles | no growth | 208 → 208 | `e2e/audit/performance.audit.ts` |
| Texture event nodes after the cycles | released | 0 | `e2e/audit/performance.audit.ts`, `src/engine/observability.test.ts` |
| Production JavaScript | — | 413 kB, 128 kB gzipped (one chunk, React included) | `npm run build` |
| CSS | — | 34.5 kB, 9.3 kB gzipped | `npm run build` |
| Fonts | — | 72.4 kB over five subsets; a Latin page loads only the 24.8 kB Latin one | `npm run build` |
| Precache for offline | — | 21 files, about 782 kB | `vite-plugin-pwa` build output |
| Manifest player render speed, three continuous layers at 48 kHz (2026-12-04, ADR 0027) | faster than real time | about 310× real time | a 300 s offline render, scratch measurement (manifest-player ticket 04) |
| Manifest player RMS per 70 s slice | off the audio thread | 6 ms on the main thread, once per segment and layer | same |
| Manifest player decoded audio held, at most (2026-12-05, manifest-player ticket 12) | — | Rainfall 54 MB, Woodland Endless 161 MB (was 157 and 610 MB holding whole recordings), plus up to two decoded chunks (about 12 MB each) while preparing | the player's own count over 10 and 15 minute renders (`npm run compare-piece`); PENDING a phone measurement |

## Optimisations

None were needed: every measure is within its budget, so nothing was changed for performance in this audit, and there is no before/after to report.

**Deferred: pruning muted Layers.** A Layer muted by the listener still runs (its oscillators and noise keep going at zero gain), so unmuting is seamless and the generative state carries on. Pruning it would save its nodes but needs a Bloom restart on unmute and its own listening pass. With every Mode at most 221 of 275 nodes at its busiest, it isn't worth the risk now; it is listed in the known limitations for handoff 8.

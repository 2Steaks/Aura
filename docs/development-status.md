# AURA development status

The honest state of the project. An area moves to **Verified** only with recorded evidence: named tests, a measurement, or a listening-log entry. "Implemented" means the code exists but hasn't been fully verified yet. The UI existing is never evidence.

Last updated: 2026-11-27 (milestone M1, ticket 04).

## Current milestone

**M1: Foundation (handoff 1).** See the [roadmap](./roadmap.md#m1-foundation-handoff-1).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Foundation documents | Done | Documents in `docs/`, `GLOSSARY.md`, `docs/adr/0001`–`0004`, `CHANGELOG.md` |
| 02 | Scaffold, minimal engine, offline test, app shell | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`; verification recorded by ticket 02 |
| 03 | Audio assertions and WAV export | Implemented (merged) | `src/testing/audio-assertions.test.ts`, `src/testing/wav.test.ts` |
| 04 | Output safety and lifecycle | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`: fade-in, fade-out, dispose and master-bus tests; `npm run verify` |
| 05 | Parameter system and layer contract | Implemented | `src/engine/control.test.ts`: clamping (snapshot and output level), click-free 0→1 jumps on a layer level and a parameter, same-seed sample-identical renders |
| 06 | First real AURA layer | Not started | — |

## Areas

| Area | State | Evidence / notes |
| --- | --- | --- |
| Architecture and planning documents | Done | This ticket |
| Project scaffold and verify command | Implemented | Ticket 02: `npm run verify` |
| Engine facade | Implemented (start, stop, dispose, setMode, setLayerLevel, setParameter, getState) | Tickets 02, 04, 05 |
| Master bus and safety limiter | Verified in Chromium (automated) | Ticket 04, see the master bus findings below |
| Parameter system and smoothing | Implemented | Ticket 05: typed ranges, clamping, `setTargetAtTime` smoothing; layer contract and registry; seeded random source; mode selection (no sound differences yet) |
| Layers | Implemented (contract plus tracer tone layer) | Ticket 05 contract; ticket 06 first real layer, handoff 2 full set |
| Offline render harness and audio assertions | Implemented | Tickets 02, 03 |
| Sound design (four modes) | Not started | Handoff 3 |
| Personalisation | Not started | Handoff 4 |
| UI | Not started | Ticket 02 (bare shell), handoff 5 |
| Storage, PWA, audio lifecycle | Not started | Handoff 6 (gesture unlock only in ticket 02) |

## Known limitations

Known now, ahead of any code. Each is explained in [architecture §10](./architecture.md#10-browser-limitations-stated-honestly).

- Background and screen-locked playback on mobile, especially iOS Safari, can't be guaranteed. This matters most for Sleep mode. To be investigated on real hardware in handoff 6.
- On iOS, Web Audio may follow the ring/silent switch unless the Audio Session API is available.
- The automated audio tests run in Chromium only. Other browsers' sound (compressor behaviour in particular) is verified by listening in handoff 7.
- The safety limiter is compressor-based and isn't a brick wall on its own (see below); a soft-clip backstop holds the ceiling. Other browsers' compressors differ and are untested.

## Master bus findings (ticket 04)

Signal path in `src/engine/master-bus.ts`: master gain (0.1, −20 dB headroom) → `DynamicsCompressorNode` limiter (threshold −1.5 dBFS, ratio 20, knee 0, attack 1 ms, release 150 ms) → `WaveShaperNode` soft-clip backstop (identity below −3 dBFS, tanh shoulder towards −1.2 dBFS, 4× oversampling) → dispose gate → destination.

- **The compressor alone overshoots in Chromium.** A sustained sine driven into the bus peaked at −0.49 dBFS (limiter input 0 dBFS), +0.73 dBFS (+20 dBFS in) and +1.96 dBFS (+40 dBFS in). Chromium's compressor also applies a fixed makeup gain (about +0.9 dB at these settings). So, per architecture §5.2, the soft-clip backstop was added.
- **With the backstop, the peak with the bus driven +60 dB beyond normal (+40 dBFS into the limiter) is −1.29 dBFS**, under the −1 dBFS ceiling. It stays at −1.29 to −1.37 dBFS from 0 dBFS to +60 dBFS input.
- **At normal levels the limiter is idle:** the tracer peaks around −20 dBFS, and a test proves the output scales exactly linearly with input there (no gain reduction, no shaping).
- **The bus delays audio by about 14.6 ms** (compressor look-ahead plus oversampling filters). Stop's fade ends 20 ms early (`MASTER_BUS_LATENCY_SECONDS`) so the *output* is exactly zero within the documented 2.5 s fade-out.
- Fades: start ramps linearly over 3.5 s; stop decays exponentially to −43 dB, then a 0.3 s linear tail to exactly 0, all computed from the envelope's own schedule (never reading `AudioParam.value` mid-automation). Dispose mutes over 30 ms, then disconnects every node.
- Driving the bus hard in tests uses the test-only `testDrive` engine option (gain in front of the master bus); the app never sets it.

## Performance measurements

None yet. Measurements against the [performance budget](./architecture.md#11-performance-budget) start in handoff 2.

## Listening log

Each audio change gets an entry (see the [development checklist](./development-checklist.md#2-audio-changes-additionally)).

| Date | Change | Seed | Devices | Duration | Findings | Action |
| --- | --- | --- | --- | --- | --- | --- |
| — | No audio exists yet | — | — | — | — | — |

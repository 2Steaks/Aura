# AURA development status

The honest state of the project. An area moves to **Verified** only with recorded evidence: named tests, a measurement, or a listening-log entry. "Implemented" means the code exists but hasn't been fully verified yet. The UI existing is never evidence.

Last updated: 2026-11-27 (milestone M1, ticket 01).

## Current milestone

**M1: Foundation (handoff 1).** See the [roadmap](./roadmap.md#m1-foundation-handoff-1).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Foundation documents | Done | Documents in `docs/`, `GLOSSARY.md`, `docs/adr/0001`–`0004`, `CHANGELOG.md` |
| 02 | Scaffold, minimal engine, offline test, app shell | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`; verification recorded by ticket 02 |
| 03 | Audio assertions and WAV export | Not started | — |
| 04 | Output safety and lifecycle | Not started | — |
| 05 | Parameter system and layer contract | Implemented | `src/engine/control.test.ts`: clamping (snapshot and output level), click-free 0→1 jumps on a layer level and a parameter, same-seed sample-identical renders |
| 06 | First real AURA layer | Not started | — |

## Areas

| Area | State | Evidence / notes |
| --- | --- | --- |
| Architecture and planning documents | Done | This ticket |
| Project scaffold and verify command | Implemented | Ticket 02: `npm run verify` |
| Engine facade | Implemented (tracer: start/stop only) | Ticket 02; full interface in tickets 04, 05 |
| Master bus and safety limiter | Not started | Ticket 04 |
| Parameter system and smoothing | Implemented | Ticket 05: typed ranges, clamping, `setTargetAtTime` smoothing; layer contract and registry; seeded random source; mode selection (no sound differences yet) |
| Layers | Implemented (contract plus tracer tone layer) | Ticket 05 contract; ticket 06 first real layer, handoff 2 full set |
| Offline render harness and audio assertions | Not started | Tickets 02, 03 |
| Sound design (four modes) | Not started | Handoff 3 |
| Personalisation | Not started | Handoff 4 |
| UI | Not started | Ticket 02 (bare shell), handoff 5 |
| Storage, PWA, audio lifecycle | Not started | Handoff 6 (gesture unlock only in ticket 02) |

## Known limitations

Known now, ahead of any code. Each is explained in [architecture §10](./architecture.md#10-browser-limitations-stated-honestly).

- Background and screen-locked playback on mobile, especially iOS Safari, can't be guaranteed. This matters most for Sleep mode. To be investigated on real hardware in handoff 6.
- On iOS, Web Audio may follow the ring/silent switch unless the Audio Session API is available.
- The automated audio tests run in Chromium only. Other browsers' sound (compressor behaviour in particular) is verified by listening in handoff 7.
- The safety limiter is compressor-based and isn't a mathematically perfect brick wall. Gain staging is designed to keep it idle; ticket 04 tests the ceiling.

## Performance measurements

None yet. Measurements against the [performance budget](./architecture.md#11-performance-budget) start in handoff 2.

## Listening log

Each audio change gets an entry (see the [development checklist](./development-checklist.md#2-audio-changes-additionally)).

| Date | Change | Seed | Devices | Duration | Findings | Action |
| --- | --- | --- | --- | --- | --- | --- |
| — | No audio exists yet | — | — | — | — | — |

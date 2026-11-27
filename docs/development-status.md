# AURA development status

The honest state of the project. An area moves to **Verified** only with recorded evidence: named tests, a measurement, or a listening-log entry. "Implemented" means the code exists but hasn't been fully verified yet. The UI existing is never evidence.

Last updated: 2026-11-27 (milestone M1, ticket 06).

## Current milestone

**M1: Foundation (handoff 1).** See the [roadmap](./roadmap.md#m1-foundation-handoff-1).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Foundation documents | Done | Documents in `docs/`, `GLOSSARY.md`, `docs/adr/0001`–`0004`, `CHANGELOG.md` |
| 02 | Scaffold, minimal engine, offline test, app shell | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`; verification recorded by ticket 02 |
| 03 | Audio assertions and WAV export | Implemented (merged) | `src/testing/audio-assertions.test.ts`, `src/testing/wav.test.ts` |
| 04 | Output safety and lifecycle | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`: fade-in, fade-out, dispose and master-bus tests; `npm run verify` |
| 05 | Parameter system and layer contract | Implemented | `src/engine/control.test.ts`: clamping (snapshot and output level), click-free 0→1 jumps on a layer level and a parameter, same-seed sample-identical renders |
| 06 | First real AURA layer | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/harmonic-pad.test.ts` (45 s render: peak, clicks, NaN/denormal, silence, spectral balance, sub-bass share, level and centroid drift; three more seeds), `src/engine/control.test.ts` (brightness and movement), see the harmonic pad findings below |

## Areas

| Area | State | Evidence / notes |
| --- | --- | --- |
| Architecture and planning documents | Done | This ticket |
| Project scaffold and verify command | Implemented | Ticket 02: `npm run verify` |
| Engine facade | Implemented (start, stop, dispose, setMode, setLayerLevel, setParameter, getState) | Tickets 02, 04, 05 |
| Master bus and safety limiter | Verified in Chromium (automated) | Ticket 04, see the master bus findings below |
| Parameter system and smoothing | Implemented | Ticket 05: typed ranges, clamping, `setTargetAtTime` smoothing; layer contract and registry; seeded random source; mode selection (no sound differences yet) |
| Layers | Implemented (contract plus the harmonic pad, the first real layer; tracer tone removed) | Ticket 05 contract; ticket 06 harmonic pad (not yet listened to); handoff 2 full set |
| Offline render harness and audio assertions | Implemented | Tickets 02, 03 |
| Sound design (four modes) | Not started | Handoff 3 |
| Personalisation | Not started | Handoff 4 |
| UI | Not started | Ticket 02 (bare shell, start/stop now plays the harmonic pad; not yet exercised by ear in a browser), handoff 5 |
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
- Driving the bus hard in tests uses the test-only `createEngineWithDrive` in `src/engine/engine.ts` (gain in front of the master bus). It is not re-exported from `index.ts`, so the app cannot reach it, and `createEngine` is the same code path with a drive of 1.

## Harmonic pad findings (ticket 06)

`src/engine/layers/harmonic-pad.ts`, registered as Layer `harmonic-pad` with Parameters `harmonic-pad.brightness` and `harmonic-pad.movement`.

**Design.** A seeded root (G2, A2, B♭2 or C3) carries an open, just-intoned voicing with no third: 1, 3/2, 2, 9/4, 3 and 4 times the root, weighted 0.65, 0.6, 0.7, 0.22, 0.42, 0.24. Each partial is a pair of oscillators on a soft custom wave (8 harmonics falling as 1/n^1.6), the second at 0.3 level, detuned apart so they beat at 0.055–0.2 Hz × movement (8–30 s periods at the default). Partials sum into a 12 dB/oct low-pass (Q 0.6, no resonance). Brightness maps 0–1 exponentially to a 200–4000 Hz cutoff (default 0.5 ≈ 890 Hz). All drift runs as seeded sine LFOs with unrelated rates and random phases, depth scaled by movement (default 0.6; values below are at movement 1):

| Drift | Depth | Rate range |
| --- | --- | --- |
| Partial level | ±50% | 0.011–0.035 Hz |
| Partial pitch | ±4 cents | 0.008–0.025 Hz |
| Partial pan centre | ±0.35 × width | 0.006–0.02 Hz |
| Filter cutoff | ±700 cents slow plus ±350 cents fast | 0.007–0.014 Hz and 0.02–0.04 Hz |

Stereo width grows with partial height (the root stays near the centre), and partials alternate sides. Movement 0 gives a still chord: no drift, and the pairs become unisons. Cost per start: 12 sounding oscillators, 20 LFOs, about 80 nodes. That is over half of the 150-node engine budget for one layer, so handoff 2 should consolidate (an AudioWorklet drift source, or control-clock automation instead of LFOs).

**Numeric inspection, 2026-11-27.** Render `renders/harmonic-pad-seed-1-45s.wav` (seed 1, 45 s, Chromium, `npm run test:renders`), analysed from the WAV with a separate script:

- Peak −19.0 dBFS; steady RMS (from 4 s on) −30.1 dBFS; crest factor 11 dB. The safety limiter stays idle.
- Spectral shares (from 4 s on): below 60 Hz 0.000%, below 250 Hz 76.9%, 250 Hz–4 kHz 23.1%, above 4 kHz 0.0000%. Mean centroid 217 Hz.
- Level over 4 s windows: spread 2.7 dB, largest window-to-window step 2.0 dB. Over 1 s windows the steady part stays between −32.1 and −27.8 dBFS.
- Centroid over 4 s windows: 194–236 Hz, a spread of 19% of the mean.
- Stereo: L/R correlation 0.94, L/R level balance 0.0 dB, so it should hold up in mono.
- Largest sample second difference 5.2e-4, 40× below the click threshold.
- Seeds 2, 77 and 4096 (60 s each, measured during tuning): peak −18.5 to −19.6 dBFS, RMS −30.0 to −30.4 dBFS, 71–75% below 250 Hz, L/R balance within 2 dB, correlation 0.89–0.92.

Expected character from the numbers, not from listening: dark and warm, and quiet. About three quarters of the energy sits below 250 Hz, so on a phone speaker mostly the upper partials and their harmonics will remain. That needs checking by ear.

**Listening pass: PENDING.** No human has heard this layer yet. The development checklist asks for at least 30 minutes for a new layer, on headphones and a phone speaker in mono, at a low level. Nothing here claims it sounds good.

**Test changes and why.** The ticket 04/05 envelope and parameter tests were written against a static, strictly periodic test tone:

- Every engine test render now uses a fixed Seed. The Seed now picks the root and every drift rate, so an unseeded test would judge a different sound on every run.
- The fade-in/out envelope tests set `harmonic-pad.movement` to 0, giving a still chord, so they still judge only the envelope (the ±3% steady-level tolerance is unchanged).
- The two "doesn't cut off on stop" checks compare RMS over 50 ms windows instead of peaks over 10–20 ms. The pad's chord only repeats every 30–41 ms (the 9/4 partial), so a short-window peak depends on where in that cycle the window lands. The 50 ms window still covers 1.2–1.6 cycles (up to ~±7% RMS), so the bounds widened from 0.9 to 0.85 (after stop) and from 1.1 to 1.15 (upper bound mid-fade-in). A real cut-off would still read as close to 0, and the click detector also guards it.
- The brightness test measures spectral centroid (dark vs bright at least 1.3× apart) instead of RMS, because a filter's job is tone colour. Movement got clamping, still-versus-moving and click-free jump tests.

**Determinism finding.** Chromium sums three or more connections into one node input in a run-dependent order. Float addition isn't associative, so same-Seed renders differed by about 2e-7 (−134 dB). With two inputs the sum is exact. `src/engine/mix.ts` (`connectSummed`) sums through a chain of two-input unity gains. The pad uses it for its partials, and the layer bank uses it for Layers, so handoff 2's extra Layers stay sample-identical. Rule for new graph code: never connect three or more sources directly into one input or AudioParam.

## Performance measurements

None yet. Measurements against the [performance budget](./architecture.md#11-performance-budget) start in handoff 2.

## Listening log

Each audio change gets an entry (see the [development checklist](./development-checklist.md#2-audio-changes-additionally)).

| Date | Change | Seed | Devices | Duration | Findings | Action |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-27 | Ticket 06 harmonic pad | 1 | None (numeric inspection only) | — | **PENDING**: no human listening pass yet. Numeric inspection recorded in the harmonic pad findings above | A human listens for ≥ 30 min (headphones, phone speaker in mono, low level) before this layer counts as verified |

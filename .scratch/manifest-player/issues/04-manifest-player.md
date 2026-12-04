# 04: The manifest player

**Status:** ready-for-agent

**Blocked by:** 03

`src/engine/manifest/player.ts`, a bus beside `recorded-bus.ts` and the Nature bus, summed after the space stage, through the master bus.

- [ ] Per layer: `AudioBufferSourceNode`s started at each segment's time and offset (seconds = frames / manifest rate), each with its envelope (eased equal-power in and out, squared where contiguous) via `setValueCurveAtTime`; the slice's RMS normalisation to `REF_RMS` (−20 dBFS); the layer's high- and low-pass as `IIRFilterNode`s with scipy's `butter(2, f, fs=ctx.sampleRate)` coefficients (computed in TS, checked against scipy values); gain = automation + drift, scheduled on the control clock ahead, like the recorded bus.
- [ ] Master filters and tilt of the manifest on the piece's bus only (not AURA's music).
- [ ] One gain per manifest layer: facade `setPieceLayer(layerId, { level, muted })`, observed in the snapshot. The wind-down fades by role (events first, beds last; ADR-017's order).
- [ ] Starts at a seeded random position on the absolute timeline (`PIECE_START_RANGE_S`, a day); play, pause, Mode change and dispose fade as every bus does.
- [ ] RMS per slice: computed from the decoded buffer once per segment, off the audio thread's critical path; measured cost on a phone-class CPU recorded in `docs/performance-baseline.md`.
- [ ] Tests on `OfflineAudioContext`: no clicks at joins over 10 minutes, the sequential take reproduced across contiguous joins, levels follow automation and drift, silent until the bank arrives.

# 04: The manifest player

**Status:** resolved (phone measurement pending)

**Blocked by:** 03

`src/engine/manifest/player.ts`, a bus beside `recorded-bus.ts` and the Nature bus, summed after the space stage, through the master bus.

- [x] Per layer: `AudioBufferSourceNode`s started at each segment's time and offset (seconds = frames / manifest rate), each with its envelope (eased equal-power in and out, squared where contiguous) via `setValueCurveAtTime`; the slice's RMS normalisation to `REF_RMS` (−20 dBFS); the layer's high- and low-pass as `IIRFilterNode`s with scipy's `butter(2, f, fs=ctx.sampleRate)` coefficients (computed in TS, checked against scipy values); gain = automation + drift, scheduled on the control clock ahead, like the recorded bus.
- [x] Master filters and tilt of the manifest on the piece's bus only (not AURA's music).
- [x] One gain per manifest layer: facade `setPieceLayer(layerId, { level, muted })`, observed in the snapshot. The wind-down fades by role (events first, beds last; ADR-017's order).
- [x] Starts at a seeded random position on the absolute timeline (`PIECE_START_RANGE_S`, a day); play, pause, Mode change and dispose fade as every bus does.
- [x] RMS per slice: computed from the decoded buffer once per segment, off the audio thread's critical path; measured cost recorded in `docs/performance-baseline.md` (desktop; a phone-class CPU is PENDING, it needs a device).
- [x] Tests on `OfflineAudioContext`: no clicks at joins over 10 minutes, the sequential take reproduced across contiguous joins, levels follow automation and drift, silent until the bank arrives.

## Comments

**2026-12-04, done but for the phone run.** `src/engine/manifest/player.ts` (`createManifestPlayer`) and `filters.ts` (scipy's Butterworths and the tilt shelves as `IIRFilterNode` coefficients, equal to scipy's to 1e-12). Each start, stop or piece change is a *run* that fades as a whole, so a stop's tail never meets the next start; a run maps the piece's absolute timeline to the context clock from a seeded point within a day, or from where the last run stopped. Segments are scheduled a horizon ahead on the control clock; the gain curve and drift as 0.25 s ramps. A segment whose recordings arrive late starts partway with a 1 s fade. Wired into the facade: `ModePreset.piece`, `setPieceBank`, `setPieceLayer`, `getState().piece`, wind-down by role (events −24 dB, textures −12 dB at the end, beds only the engine's own fall).

Tests (`player.test.ts`, `engine-piece.test.ts`, a 16 kHz test piece in `test-piece.ts`): no clicks over 10 minutes; a sequential take reproduced through its contiguous joins to 1e-4; per-second levels within 0.5 dB of automation plus drift; silent until the bank arrives; mute; wind-down; resume. Breaking the squared joins or the drift on purpose fails them.

Desktop cost: a three-layer piece renders at about 310× real time at 48 kHz; one 70 s slice's RMS takes 6 ms. **Memory is the open problem**: the player holds whole decoded recordings, float32 stereo. Rainfall's trimmed recordings (409 s) decode to about 157 MB, Woodland Endless's (1588 s) to about 610 MB, too much for an iPhone. See ticket 12.

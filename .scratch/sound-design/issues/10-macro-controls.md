# 10: Intensity, movement and texture controls

**What to build:** Three controls, each set from 0 to 1, that let the listener tune a mode without breaking it. Intensity makes the sound fuller or sparser, movement scales how much it evolves and moves, and texture balances pitched tone against organic texture. Each Mode definition maps these values onto its own ranges, so the controls can never push a mode outside its designed character. They go through the existing set-parameter facade, ready for handoff 5's UI and handoff 4's adjustments. Source: `.scratch/sound-design/spec.md`.

**Blocked by:** 05, 06, 07

**Status:** resolved (listening pass PENDING)

- [x] Intensity, movement and texture are accepted through set parameter, smoothed and clamped
- [x] Each Mode definition declares how the three controls map onto its ranges; defaults live in preset data
- [x] Test: in every mode, sweeping each control from 0 to 1 stays within that mode's frequency profile and loudness tolerance
- [x] Test: intensity raises density and level within bounds; movement raises change over time; texture shifts the tone/noise balance
- [x] Test: a sudden jump in any control is click-free
- [x] Control values appear in the state snapshot

## Comments

**2026-11-28, mode-relative macros done (listening pending).**
- **Engine side** (audio-engine ticket 08): `engine.setMacro(id, 0–1)` for the six macros, clamped, gliding over about 4 s, reported in the snapshot's `macros`. It's a dedicated method rather than `setParameter`, which keeps macros on top of the Layer values instead of overwriting them. Effects and glides are proven on the neutral Soundscape in `src/engine/macros.test.ts`: intensity louder and fuller, movement deepens drifts without changing level, texture tilts noise against tone, an instant full-scale change has no step or click.
- **Mode mapping:** each flagship Preset narrows the macros' reach (`soundscape.macros`), from its sheet's Macros section. Sleep narrowest (brightness barely up, movement ×0.25–1.2, texture +2.5 dB at most); Creative widest. Creative's texture tops out at +4.5 dB: at +6 its glints lifted the centroid 0.6 octave and peaks to −5 dBFS, and its sheet asks for about +3.
- **Defaults:** every `macroDefaults` is now 0.5, the engine's "Preset as designed". A Preset's character lives in its data, not in an off-centre start.
- **Test:** `src/engine/modes/macros-by-mode.test.ts` renders every Mode with Intensity, Movement and Texture at 0, at 0.5, and jumped to 1. The mapping is monotonic, so the extremes bound the sweep. At the extremes:
  - clean and click-free across the jump;
  - peaks under −4 dBFS at the top (measured −4.95 to −6.4), so the limiter stays idle;
  - loudness between −26 and −16 LUFS (measured −23.5 to −17.6), and always louder at the top;
  - centroid within half an octave of the same Mode at neutral over the same stretch;
  - high band under each sheet's cap;
  - the brightness order between Modes holds at both extremes.

Correction on the way: a first version compared extremes with each Mode's 180 s default centroid, measured from 5.5 s. Over the test's own 40–90 s stretch, Relax at neutral is 205 Hz, not 257. Against that wrong baseline Relax looked as if it left its profile, and I narrowed its reach; that was reverted once the test compared like with like.

Open for the ear: whether each extreme still sounds like its Mode (Sleep at texture 0 is drone and foundation; Creative at movement 0 a still chord wash).

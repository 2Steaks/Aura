# 10: Later: events, reverb, width, fixed pieces

**Status:** events and triggers done; the rest needs-triage

Not needed by any signed-off piece yet. Each when a piece wants it:

- ~~Events and phrase pools~~ (done 2026-12-05) (`timeline.py` onsets, `_make_event`, constraints, `_phrase_assignment`), needing numpy's ziggurat `normal`/`standard_normal` and `exponential` in ticket 01's port.
- ~~Triggers (`triggers`, deferral).~~ (done 2026-12-05)
- Reverb sends with the procedural IR (`dsp.synth_ir`), as a `ConvolverNode` with the same IR.
- Width below 1 (`apply_width`, `pan_static` with ITD and the rear shelf), moving sources.
- Time-varying low-pass, EQ bands.
- Fixed-length pieces (play once, or loop by cycle?). ~~Standalone pieces outside the music~~ (done 2026-12-07, ADR 0028).

## Comments

**2026-12-05, events and triggers done.** numpy's `normal` and `exponential` ported bit for bit (`numpy-ziggurat.ts`, tables generated from numpy 2.5.5's header; 12,000 long-run draws exact). `timeline.ts` ports `compile_timeline`: Poisson, jittered and clustered onsets (numpy's pairwise `sum`, `cumsum`, `searchsorted`, Python's half-even `round`), each event's variation, triggers, min gap, max simultaneous, avoid-overlap deferral. The plan adds `eventsBetween` (cycles stitched with the min gap held across a seam), phrase pools and assignment (keyed by layer and cycle, as Python's cache is), and event models in source resolution. 26 fixture plans reproduce, floats to 1e-9, among them soundscape-skills' synthetic woodland (all patterns, triggers, about 650 events an hour) and a fixed-length copy.

The player plays recorded event layers: each phrase cut and peak-normalised as `_cut_phrase` does (mono, 8 ms edges), from chunks like the beds, at the event's pitch and stretch as one playback rate, its own low-pass, its level (gain plus the layer's curve at its onset, less the curve's base), its fade-in, then equal-power pan with the far-ear delay and the rear shelf, or a moving pan. Tested (`player-events.test.ts`): onsets, levels and pans to 0.5 dB, silence between. Against soundscape-skills (a draft of Woodland Endless with three recorded bird layers, one drifting): every layer within 0.05 LU; bands within 0.12 dB except the top band of the robin (−0.7 dB) and wood pigeon (−0.4 dB), within the 1 dB tolerance, probably the browser's playback-rate interpolation against Python's two-step resample.

soundscape-skills' `aura` profile no longer warns about recorded event layers or triggers, so such pieces import. Procedural and hybrid events still don't play (the profile still warns), nor do reverb sends.

**2026-12-07, standalone pieces and composed takes.** soundscape-skills' engine decisions version 2 (its ADR-028): a composed take is its loop plus the loop's first 10 s, so its wrap is a contiguous join, not a crossfade (which swelled the music 3 dB every cycle). Ported in `sequentialContiguous`; fixtures regenerated (every older plan changed only its version number) with Warm Chords and Birdsong added. A piece that plays a composed take is imported over a silent bed (ADR 0028; `--bed` overrides). Warm Chords and Birdsong imported as a draft in Relax: within 0.01 LU of soundscape-skills per layer.

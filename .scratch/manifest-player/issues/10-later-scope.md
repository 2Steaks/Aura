# 10: Later: events, reverb, width, fixed pieces

**Status:** needs-triage

Not needed by any signed-off piece yet. Each when a piece wants it:

- Events and phrase pools (`timeline.py` onsets, `_make_event`, constraints, `_phrase_assignment`), needing numpy's ziggurat `normal`/`standard_normal` and `exponential` in ticket 01's port.
- Triggers (`triggers`, deferral).
- Reverb sends with the procedural IR (`dsp.synth_ir`), as a `ConvolverNode` with the same IR.
- Width below 1 (`apply_width`, `pan_static` with ITD and the rear shelf), moving sources.
- Time-varying low-pass, EQ bands.
- Fixed-length pieces (play once, or loop by cycle?) and standalone pieces outside the music.

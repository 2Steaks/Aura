# 01: Tracer: one piece of directional feedback changes the sound

**What to build:** The thinnest complete path through personalisation. In the app shell, I tap "less movement" during a session in one mode. The feedback is stored locally in IndexedDB. The personalisation engine turns it into a movement preference bias for that mode, the engine applies the bias, and the soundscape audibly carries less movement, with a smooth transition. A brand-new profile sounds exactly like the designed default.

**Blocked by:** None (can start immediately; assumes handoffs 1–3 are complete)

**Status:** implemented (manual browser check PENDING)

- [x] Personalisation module exists with no React, DOM or Web Audio imports, created with an injected store and clock
- [x] Store port with an IndexedDB adapter: append events, query events, delete all
- [x] Facade records directional feedback (movement only for now) and returns a typed preference bias for a mode
- [x] Engine facade gains one method that applies a preference bias; the active mode's sound design maps the movement dimension onto its movement range, clamped to the designed range and applied through the existing smoothed ramps
- [x] Minimal unstyled "less movement" / "more movement" control in the shell, plus a readout of the current movement bias
- [x] Facade test (real IndexedDB, fixed clock): a new profile gives zero bias; recorded feedback gives a negative movement bias for that mode only; the bias survives re-creating the facade on the same store
- [x] Engine test (offline render, fixed seed): zero bias is sample-identical to no bias; a low-movement bias gives measurably lower modulation variance and passes peak, click and NaN assertions; applying it mid-render causes no discontinuity
- [x] `GLOSSARY.md` gains: preference dimension, preference bias, personal sound profile, soundscape fingerprint, anchor, signal, exploration floor
- [x] ADRs recorded: (a) event-sourced, explainable weighted model instead of ML; (b) personalisation bounded to each mode's designed ranges
- [ ] Manually verified in desktop Chrome (PENDING: needs a person); changelog and development status updated (done)

## Comments

**2026-11-28, implemented.**

- **Module.** `src/personalisation/` (events, IndexedDB store port, facade), with an injected store and clock.
- **Engine.** `setPreferenceBias(bias)` leans the macros by bias × the Soundscape's `personalisation.maxShift`. That's the Mode's declared limit, set per Preset by sound design.
- **Shell.** Less/more movement buttons and a readout. The bias is applied at start and after each tap.
- **Interim fold.** A bounded sum of 0.2 per tap. The evidence model replaces it in ticket 03.
- **Glossary and ADRs.** Seven glossary terms added; ADRs 0012 (event-sourced weighted model) and 0013 (bounded by Mode design).
- **Not done:** the manual check in desktop Chrome. It needs a person: start the demo, tap "Less movement" five times, hear the drift calm over about 4 s, reload, start again, and confirm the readout and the sound are still leaned.

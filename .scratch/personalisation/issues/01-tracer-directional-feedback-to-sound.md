# 01: Tracer: one piece of directional feedback changes the sound

**What to build:** The thinnest complete path through personalisation. In the app shell, I tap "less movement" during a session in one mode. The feedback is stored locally in IndexedDB. The personalisation engine turns it into a movement preference bias for that mode, the engine applies the bias, and the soundscape audibly carries less movement, with a smooth transition. A brand-new profile sounds exactly like the designed default.

**Blocked by:** None (can start immediately; assumes handoffs 1–3 are complete)

**Status:** ready-for-agent

- [ ] Personalisation module exists with no React, DOM or Web Audio imports, created with an injected store and clock
- [ ] Store port with an IndexedDB adapter: append events, query events, delete all
- [ ] Facade records directional feedback (movement only for now) and returns a typed preference bias for a mode
- [ ] Engine facade gains one method that applies a preference bias; the active mode's sound design maps the movement dimension onto its movement range, clamped to the designed range and applied through the existing smoothed ramps
- [ ] Minimal unstyled "less movement" / "more movement" control in the shell, plus a readout of the current movement bias
- [ ] Facade test (real IndexedDB, fixed clock): a new profile gives zero bias; recorded feedback gives a negative movement bias for that mode only; the bias survives re-creating the facade on the same store
- [ ] Engine test (offline render, fixed seed): zero bias is sample-identical to no bias; a low-movement bias gives measurably lower modulation variance and passes peak, click and NaN assertions; applying it mid-render causes no discontinuity
- [ ] `GLOSSARY.md` gains: preference dimension, preference bias, personal sound profile, soundscape fingerprint, anchor, signal, exploration floor
- [ ] ADRs recorded: (a) event-sourced, explainable weighted model instead of ML; (b) personalisation bounded to each mode's designed ranges
- [ ] Manually verified in desktop Chrome; changelog and development status updated

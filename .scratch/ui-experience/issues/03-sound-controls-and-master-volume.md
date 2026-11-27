# 03: Sound controls and master volume

**What to build:** Intensity, texture and movement controls plus master volume on the Listening view. The three sound controls are engine-level macro Parameters (their mapping onto Layer Parameters is defined by sound design), so the UI only sets the macro value. Controls work by touch drag, mouse, scroll wheel and keyboard arrows. They're large enough for precise use on an iPhone, show their value without numbers by default, and announce values to screen readers (for example "Intensity, 40%"). Updates are limited to one per animation frame per Parameter, and the engine handles smoothing. The last-used values are remembered per Mode and restored when you switch back. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] If the facade doesn't yet expose intensity, texture and movement as macro Parameters, add them to the engine (not mapped in the UI)
- [ ] Each control sends values through the facade, at most one update per animation frame per Parameter
- [ ] Master volume is separate from intensity
- [ ] Touch, mouse, scroll and arrow-key input all work, and targets are at least 44×44 pt
- [ ] Accessible slider semantics with names and announced values
- [ ] Per-Mode values persisted in the settings store and restored when the Mode changes
- [ ] App-root test: dragging intensity sends monotonically increasing values to the fake engine
- [ ] App-root test: values set in Relax are restored after switching to Focus and back
- [ ] Manually verified: dragging each control end to end produces smooth glides with no audible steps
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated

# 02: Mode selector

**What to build:** You can switch between Deep Focus, Creative, Relax and Sleep from the Listening view. Changing Mode while playing crossfades smoothly (handled by the engine). Each Mode has a short, honest description of its sonic character, never of claimed effects. On desktop, keys 1–4 select Modes and space toggles play/pause. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 01

**Status:** done (manual check pending)

- [x] Mode selector shows all four Modes and highlights the active one from the state snapshot
- [x] Selecting a Mode calls set mode on the facade
- [x] Mode descriptions describe sonic character only, with no scientific or cognitive claims
- [x] Keyboard: 1–4 select Modes, space toggles play/pause, and neither fires while a text input has focus
- [x] Mode selector is keyboard-navigable with correct roles and accessible names
- [x] App-root tests cover selection by tap and by keyboard, and the shortcut behaviour
- [ ] Manually verified: switching Mode while playing has no audible jolt
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented. Choosing a Mode also records `mode-selected` (history only) and, during a session, applies the new Mode's bias. The description shows while paused and fades back while playing.

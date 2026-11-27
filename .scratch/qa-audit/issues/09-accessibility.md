# 09: Accessibility

**What to build:** Seam B proof that AURA is usable without a mouse, without sight and without motion. Automated axe-core scans (WCAG 2.2 AA) on every screen and in key states (playing, paused, sleep timer set, dialogs open). Keyboard-only tests reach and operate every control (play/pause, modes, sliders, timers, screens, data controls) with a visible focus indicator. Every control has a clear name, role and current value. Playback state and mode changes are announced. Contrast holds against the dark palette. With reduced motion emulated, the visualisation drops to its reduced or static profile. Touch targets are at least the minimum size at iPhone viewport.

Spec: `.scratch/qa-audit/spec.md` (stories 57–64; Accessibility tooling).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** ready-for-agent

- [ ] axe scans pass with no serious or critical violations on every screen and key state
- [ ] Keyboard-only test operates every control; focus is always visible and never trapped
- [ ] Sliders expose name, value and value text; the play control exposes state
- [ ] Playback state and mode changes are announced via a live region
- [ ] All text and control contrast meets AA
- [ ] Reduced-motion emulation measurably lowers or stops visualisation motion
- [ ] Touch targets meet minimum size at iPhone viewport
- [ ] Defects fixed with regression tests
- [ ] Verify command passes

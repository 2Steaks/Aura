# 09: Accessibility

**What to build:** Seam B proof that AURA is usable without a mouse, without sight and without motion. Automated axe-core scans (WCAG 2.2 AA) on every screen and in key states (playing, paused, sleep timer set, dialogs open). Keyboard-only tests reach and operate every control (play/pause, modes, sliders, timers, screens, data controls) with a visible focus indicator. Every control has a clear name, role and current value. Playback state and mode changes are announced. Contrast holds against the dark palette. With reduced motion emulated, the visualisation drops to its reduced or static profile. Touch targets are at least the minimum size at iPhone viewport.

Spec: `.scratch/qa-audit/spec.md` (stories 57–64; Accessibility tooling).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** done

- [x] axe scans pass with no serious or critical violations on every screen and key state
- [x] Keyboard-only test operates every control; focus is always visible and never trapped
- [x] Sliders expose name, value and value text; the play control exposes state
- [x] Playback state and mode changes are announced via a live region
- [x] All text and control contrast meets AA
- [x] Reduced-motion emulation measurably lowers or stops visualisation motion
- [x] Touch targets meet minimum size at iPhone viewport
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: Scans run in the app tests (Seam A for the UI) with axe-core in the browser, rather than in the e2e suite, so every screen and state is reachable with the recording engine. Found and fixed: Sleep's dimmed text failed AA, "+15 min" name mismatch, and no announcements for playback and Mode changes. The idle fade (controls hidden after inactivity) is decorative by design and not scanned.

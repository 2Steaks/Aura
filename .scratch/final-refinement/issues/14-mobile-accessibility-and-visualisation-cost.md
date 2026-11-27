# 14: Mobile, accessibility and visualisation cost

**What to build:** AURA is comfortable one-handed on an iPhone-sized screen in the dark, and fully usable by keyboard and screen reader. The visualisation stays smooth without draining the battery: it calms down when paused, hidden or quiet, and respects reduced motion.

**Blocked by:** 09

**Status:** ready-for-agent

- [ ] Primary controls (play/pause, mode, volume, timer) are within thumb reach and meet touch-target sizing at iPhone width
- [ ] Every control is keyboard-reachable with visible focus; an end-to-end test drives play/pause and mode switching by keyboard alone
- [ ] Controls have accessible names and expose their current value
- [ ] Contrast meets WCAG AA on the dark palette
- [ ] The visualisation lowers frame rate and complexity when paused or the tab is hidden, and uses a reduced form under reduced motion; an end-to-end test confirms reduced-motion emulation is honoured
- [ ] The visualisation is driven by engine parameters, not per-frame FFT, wherever possible
- [ ] Typecheck, lint, tests and build pass

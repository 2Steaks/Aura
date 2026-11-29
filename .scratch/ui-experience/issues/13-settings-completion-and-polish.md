# 13: Settings completion and final polish

**What to build:** Finish Settings and bring the experience up to a coherent, premium standard. Settings gains: dim or turn off the visualisation, a reduced-motion override, optional screen wake lock while playing (re-acquired when the app becomes visible again, with silent fallback where unsupported), and an honest note about background playback limits on the current browser. Then do a full accessibility and polish pass, and record the manual checks on real devices. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12

**Status:** done (manual checks pending)

- [x] Visualisation dim/off and reduced-motion override settings, wired to the renderer and the mapping
- [x] Screen wake lock option using the Wake Lock API, re-acquired on visibility return, degrading silently
- [x] Background playback note, worded honestly for the detected browser and with no false promises
- [x] Every control has an accessible name and value; full keyboard reachability with visible focus
- [x] All token pairings meet WCAG AA contrast
- [x] Copy audit: no scientific or cognitive claims anywhere
- [x] App-root tests: settings changes persist and take effect; an accessibility sweep checks that every interactive element has a name
- [ ] Manual checks recorded in the development status document: iPhone Safari (first-tap unlock, reach, safe areas, sheets, 30-minute smoothness and battery); desktop Chrome and Safari (advanced panel, shortcuts, listening pass while dragging every control, no audio dropouts)
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-29: Implemented. The manual device checks are listed in the development status for a person to do. The developer view stays at `?dev`: it still holds controls the interface spec doesn't ask for ("less/more" taps, "distracting" and ban for textures, the Seed, the quality tier), which handoff 7's audit can decide on.

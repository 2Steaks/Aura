# 13: Settings completion and final polish

**What to build:** Finish Settings and bring the experience up to a coherent, premium standard. Settings gains: dim or turn off the visualisation, a reduced-motion override, optional screen wake lock while playing (re-acquired when the app becomes visible again, with silent fallback where unsupported), and an honest note about background playback limits on the current browser. Then do a full accessibility and polish pass, and record the manual checks on real devices. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12

**Status:** ready-for-agent

- [ ] Visualisation dim/off and reduced-motion override settings, wired to the renderer and the mapping
- [ ] Screen wake lock option using the Wake Lock API, re-acquired on visibility return, degrading silently
- [ ] Background playback note, worded honestly for the detected browser and with no false promises
- [ ] Every control has an accessible name and value; full keyboard reachability with visible focus
- [ ] All token pairings meet WCAG AA contrast
- [ ] Copy audit: no scientific or cognitive claims anywhere
- [ ] App-root tests: settings changes persist and take effect; an accessibility sweep checks that every interactive element has a name
- [ ] Manual checks recorded in the development status document: iPhone Safari (first-tap unlock, reach, safe areas, sheets, 30-minute smoothness and battery); desktop Chrome and Safari (advanced panel, shortcuts, listening pass while dragging every control, no audio dropouts)
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated

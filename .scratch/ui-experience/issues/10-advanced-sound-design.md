# 10: Advanced sound design

**What to build:** Deeper sound design controls that never crowd the main view. On desktop, a persistent, collapsible side panel beside the Listening view; on phone, a bottom sheet with grouped sections. It provides level and mute for each Layer (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture), each Layer's key Parameters within their safe ranges, and modulation and space controls (movement depth/rate, stereo width, reverb/delay). Values are shown precisely, with units where meaningful. Settings that differ from the Mode/Preset defaults are marked, and "return to Mode defaults" resets them. Because both the panel and the main sound controls read from the same engine snapshot, moving a main sound control visibly updates the Parameters it drives. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 03, 05

**Status:** ready-for-agent

- [ ] Wide: collapsible side panel, with its collapsed state remembered; compact: bottom sheet with grouped sections
- [ ] Per-Layer level and mute through set layer level; Layer Parameters through set parameter, limited to the ranges the facade reports
- [ ] Modulation and space controls
- [ ] Precise value display with units; marking of settings that differ from defaults; reset to Mode defaults
- [ ] All values come from the state snapshot (no UI-side mapping of macros)
- [ ] App-root tests: changing a Layer level calls the facade; a fake snapshot change after a macro move updates the displayed Parameters; reset calls the facade and clears the marking; panel in wide vs sheet in compact
- [ ] Manually verified: sweeping every Parameter across its range produces no harsh or clicking sound
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated

# 10: Advanced sound design

**What to build:** Deeper sound design controls that never crowd the main view. On desktop, a persistent, collapsible side panel beside the Listening view; on phone, a bottom sheet with grouped sections. It provides level and mute for each Layer (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture), each Layer's key Parameters within their safe ranges, and modulation and space controls (movement depth/rate, stereo width, reverb/delay). Values are shown precisely, with units where meaningful. Settings that differ from the Mode/Preset defaults are marked, and "return to Mode defaults" resets them. Because both the panel and the main sound controls read from the same engine snapshot, moving a main sound control visibly updates the Parameters it drives. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 03, 05

**Status:** done (manual check pending)

- [x] Wide: collapsible side panel, with its collapsed state remembered; compact: bottom sheet with grouped sections
- [x] Per-Layer level and mute through set layer level; Layer Parameters through set parameter, limited to the ranges the facade reports
- [x] Modulation and space controls
- [x] Precise value display with units; marking of settings that differ from defaults; reset to Mode defaults
- [x] All values come from the state snapshot (no UI-side mapping of macros)
- [x] App-root tests: changing a Layer level calls the facade; a fake snapshot change after a macro move updates the displayed Parameters; reset calls the facade and clears the marking; panel in wide vs sheet in compact
- [ ] Manually verified: sweeping every Parameter across its range produces no harsh or clicking sound
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented. The conductor's Scenes called the same `setLayerLevel`/`setParameter`, so a listener's change would have been undone at the next Scene, and the UI couldn't tell a Scene's value from a listener's. The engine now keeps facade calls as overrides (held against Scenes, cleared by `setMode`, shown in the snapshot) and has `resetOverrides`; the marking comes from the snapshot. Macros act on top of Parameters in this engine rather than rewriting them, so story 64's consistency shows through the panel's six macros (the three from the Listening view read from the same snapshot), not through Parameter values moving.

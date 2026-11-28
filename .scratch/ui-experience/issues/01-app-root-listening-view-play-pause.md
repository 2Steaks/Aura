# 01: App root, listening view and play/pause

**What to build:** The thinnest complete path through the AURA interface. Open the app and you land on the Listening view: the AURA wordmark, the current Soundscape name and Mode, and one play/pause control. Play fades in and pause fades out (both through the engine facade), and the first tap unlocks audio on iOS Safari. The App is assembled from injected dependencies (the engine facade via the UI adapter, the personalisation interface, and storage repositories), so tests can render the whole App with a recording fake engine and in-memory repositories. The design tokens (colour, type, spacing, motion, z-layers) and the locally bundled font are set up here. Engine errors such as audio being blocked appear as calm, actionable messages. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** None (can start immediately). Needs the foundation and handoffs 2–4 to be done.

**Status:** done (manual check pending)

- [x] App composition root takes the engine facade, the personalisation interface and storage repositories as injected dependencies, and the UI never constructs them
- [x] A recording fake engine implements the real facade interface, records calls, and can push state snapshots
- [x] A contract test runs the same small scenario against the fake and the real engine (offline context), so the fake can't drift from the facade
- [x] In-memory implementations of the settings, favourites, session-history, Profile and data-management interfaces exist
- [x] Design tokens defined once (dark navy, deep blue, muted violet, subtle cyan, per-Mode accent slots, motion durations/easings), and the font is bundled locally
- [x] Listening view shows the wordmark, Soundscape name and Mode from the engine state snapshot
- [x] Play/pause calls start/stop on the facade and reflects the playing state from the snapshot
- [x] Engine error states are mapped to calm, actionable messages, with no raw errors shown
- [x] App-root test (Vitest browser mode): tapping play calls start, tapping again calls stop, and the label and accessible name update
- [x] App-root test: an error snapshot from the fake engine shows the matching message
- [ ] Manually verified: play produces sound in desktop Chrome and on the first tap in iOS Safari
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented. The favourites, session-history, profile and data-management interfaces are the personalisation facade (memory store in tests, IndexedDB in production), not separate repositories. The fake engine delegates to a real engine on an unrendered OfflineAudioContext. The Soundscape line shows the Scene playing (the flagship Presets share their Mode's name). Manual check in desktop Chrome and iOS Safari still pending; headless Chromium plays and shows the Scene.
- 2026-11-28: The user reported "app and sound is working!" (browser not stated). The iOS Safari first-tap check stays open until confirmed on an iPhone.

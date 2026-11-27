# 01: App root, listening view and play/pause

**What to build:** The thinnest complete path through the AURA interface. Open the app and you land on the Listening view: the AURA wordmark, the current Soundscape name and Mode, and one play/pause control. Play fades in and pause fades out (both through the engine facade), and the first tap unlocks audio on iOS Safari. The App is assembled from injected dependencies (the engine facade via the UI adapter, the personalisation interface, and storage repositories), so tests can render the whole App with a recording fake engine and in-memory repositories. The design tokens (colour, type, spacing, motion, z-layers) and the locally bundled font are set up here. Engine errors such as audio being blocked appear as calm, actionable messages. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** None (can start immediately). Needs the foundation and handoffs 2–4 to be done.

**Status:** ready-for-agent

- [ ] App composition root takes the engine facade, the personalisation interface and storage repositories as injected dependencies, and the UI never constructs them
- [ ] A recording fake engine implements the real facade interface, records calls, and can push state snapshots
- [ ] A contract test runs the same small scenario against the fake and the real engine (offline context), so the fake can't drift from the facade
- [ ] In-memory implementations of the settings, favourites, session-history, Profile and data-management interfaces exist
- [ ] Design tokens defined once (dark navy, deep blue, muted violet, subtle cyan, per-Mode accent slots, motion durations/easings), and the font is bundled locally
- [ ] Listening view shows the wordmark, Soundscape name and Mode from the engine state snapshot
- [ ] Play/pause calls start/stop on the facade and reflects the playing state from the snapshot
- [ ] Engine error states are mapped to calm, actionable messages, with no raw errors shown
- [ ] App-root test (Vitest browser mode): tapping play calls start, tapping again calls stop, and the label and accessible name update
- [ ] App-root test: an error snapshot from the fake engine shows the matching message
- [ ] Manually verified: play produces sound in desktop Chrome and on the first tap in iOS Safari
- [ ] Typecheck, lint, tests and build pass; changelog and development status updated

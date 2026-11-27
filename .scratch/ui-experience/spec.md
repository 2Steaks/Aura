# Spec: AURA UI and Product Experience (Handoff 5)

Status: ready-for-agent

Source: `plan/handoff-5.md`, governed by `instruction.md`. Builds on `.scratch/foundation/spec.md`. Depends on handoffs 2–4 (engine layers, mode sound design, personalisation) for real content. Storage interfaces are defined here, but their IndexedDB implementations arrive in handoff 6.

## Problem Statement

By this point AURA can generate beautiful, evolving Soundscapes, but the only way to hear them is a bare start/stop shell. I can't choose a Mode, shape the sound, see what's playing, check my Session history, save favourites or manage my data. A typical music-player interface, with track lists, big transport buttons and EQ bars, would fight the product. AURA is meant to be something I put on and forget, not something I operate. On my iPhone the controls need to be reachable with one thumb in a dark room. On desktop I want to get into the deeper sound design without it cluttering the calm main view. And whatever I see should come from the sound itself, not be decoration painted on top.

## Solution

A single, coherent, atmospheric application built around one main **Listening view**:

- A full-bleed, slowly flowing generative visualisation, driven by the engine's live parameters (Mode, intensity, texture, movement, layer levels, slow modulation phase, gentle output level). It fills the background and is the visual identity of AURA.
- Laid over it, minimal controls: AURA wordmark, current Soundscape name and Mode, a single play/pause, session timer, Mode selector, and three **macro controls** (intensity, texture, movement) plus master volume. Controls fade back when idle and return on touch, pointer movement or keyboard focus.
- Secondary screens that open as sheets/panels over the Listening view and never as separate "pages" that stop the atmosphere: Soundscape explorer, Favourites, Session history, Personal preferences (the Profile), Advanced sound design (per-Layer and per-Parameter control), Settings, and Privacy & data.
- **iPhone-first layout**: thumb-zone controls at the bottom, bottom sheets for secondary screens, safe-area aware, large touch targets, gestures with visible equivalents.
- **Desktop layout**: the same Listening view, plus a persistent, collapsible side panel that shows the advanced sound design controls without crowding the centre.
- The whole UI talks to the engine only through the engine facade (via the thin UI adapter from the foundation), and to personalisation and storage only through their interfaces.

## User Stories

### Main Listening view
1. As a listener, I want to open AURA and land straight on the Listening view, so that I can start sound within one tap.
2. As a listener, I want one clear play/pause control, so that starting and stopping is unambiguous.
3. As a listener, I want play to fade in and pause to fade out (through the facade), so that the UI never causes an abrupt sound.
4. As a listener, I want the first play tap to unlock audio on iOS Safari, so that the app is never silently stuck.
5. As a listener, I want to see the current Mode and Soundscape name, so that I know what I'm listening to.
6. As a listener, I want a session timer showing how long I've been listening, so that I'm aware of time passing without checking another app.
7. As a listener, I want the session timer to be understated (and hideable in settings), so that it doesn't make listening feel like a stopwatch.
8. As a listener, I want the AURA wordmark present but quiet, so that the app feels branded without shouting.
9. As a listener, I want controls to fade back after a period of inactivity, so that the visualisation and the calm aren't interrupted by UI chrome.
10. As a listener, I want any tap, pointer movement or key press to bring the controls back instantly, so that I'm never hunting for them.
11. As a listener, I want controls to stay visible while a screen reader or keyboard focus is inside them, so that auto-hide never fights accessibility.

### Modes
12. As a listener, I want a Mode selector for Deep Focus, Creative, Relax and Sleep, so that I can pick the environment that suits what I'm doing.
13. As a listener, I want switching Mode while playing to crossfade smoothly, so that changing Mode never jolts me.
14. As a listener, I want each Mode to have a short, honest description (character, not claimed effects), so that I understand the difference without false promises.
15. As a listener, I want the visualisation's palette and motion to shift subtly per Mode, so that each Mode feels visually distinct too.
16. As a listener in Sleep Mode, I want sleep timer and fade-out controls right on the Listening view, so that I can set them without digging.
17. As a listener in Sleep Mode, I want the UI to dim further and controls to hide sooner, so that the screen doesn't keep me awake.
18. As a listener, I want to see time remaining on an active sleep timer, and be able to extend or cancel it, so that I stay in control.

### Macro controls
19. As a listener, I want an intensity control, so that I can make the sound more present or more recessive.
20. As a listener, I want a texture control, so that I can move between smoother and more grainy/organic character.
21. As a listener, I want a movement control, so that I can choose between stillness and more evolving, spatial motion.
22. As a listener, I want a master volume control separate from intensity, so that loudness and character are adjusted independently.
23. As a listener, I want macro control changes to be heard as smooth glides, never steps, so that dragging a control is pleasant to listen to.
24. As a listener, I want macro controls to show their value at a glance without numbers by default, so that the interface stays calm.
25. As a listener, I want macro controls to work with touch drag, mouse, scroll and keyboard arrows, so that every input method feels natural.
26. As a listener, I want macro controls to be large enough to adjust precisely on an iPhone, so that I don't overshoot in the dark.
27. As a listener, I want my macro settings remembered per Mode, so that returning to a Mode sounds the way I left it.

### Visualisation
28. As a listener, I want a flowing, organic, slowly changing abstract visualisation, so that the screen feels alive without being distracting.
29. As a listener, I want the visualisation driven by the actual audio parameters (Mode, macros, layer levels, modulation, output level), so that what I see reflects what I hear.
30. As a listener, I want the visualisation never to show EQ bars or a spectrum analyser as its main visual, so that AURA doesn't look like a generic music player.
31. As a listener, I want the visualisation to change slowly, without flashes or sudden cuts, so that it supports calm rather than grabbing attention.
32. As a listener, I want the visualisation to settle into a slow, quiet state when paused, so that the app still looks intentional when silent.
33. As a listener with reduced-motion enabled, I want a near-static, gently shifting visualisation, so that motion never makes me uncomfortable.
34. As a listener, I want the visualisation to pause rendering when the tab or app is hidden, so that it doesn't waste battery.
35. As a listener, I want the visualisation to never cause audio glitches, so that sound quality is never traded for visuals.
36. As a listener on a low-power device, I want the visualisation to reduce its detail or frame rate automatically, so that the experience stays smooth.
37. As a listener, I want an option to dim or turn off the visualisation, so that I can use AURA as pure sound at night.

### Soundscape explorer
38. As a listener, I want a Soundscape explorer listing the curated Presets for each Mode, so that I can discover variations the sound designer intended.
39. As a listener, I want each Preset to show its name, Mode and a short character description, so that I can choose without auditioning everything.
40. As a listener, I want each Preset to show a small live or representative visual swatch, so that browsing feels atmospheric rather than like a list of files.
41. As a listener, I want selecting a Preset to crossfade into it, so that exploring never produces abrupt changes.
42. As a listener, I want to favourite a Preset from the explorer, so that I can return to it quickly.

### Favourites
43. As a listener, I want to save the current Soundscape (Mode, Preset, macro values and advanced settings) as a favourite with a name, so that I can recreate a sound I loved.
44. As a listener, I want a Favourites screen listing my saved Soundscapes, so that I can start one in one tap.
45. As a listener, I want to rename and delete favourites, so that the list stays tidy.
46. As a listener, I want starting a favourite to restore its settings while the generative variation continues to evolve, so that it feels familiar but never identical or looped.

### Session history
47. As a listener, I want a Session history showing past Sessions (date, Mode, Soundscape, duration, rating), so that I can see how I've been using AURA.
48. As a listener, I want to resume a past Session's Soundscape from history, so that I can return to a good one.
49. As a listener, I want to rate a Session at its end (or later from history), lightly and without being nagged, so that personalisation learns from me without becoming a chore.
50. As a listener, I want to delete individual history entries, so that I control what's kept.

### Personal preferences (Profile)
51. As a listener, I want a Personal preferences screen showing my learned Profile in plain language (for example "you tend to prefer low movement in Relax"), so that I understand what AURA has learned.
52. As a listener, I want to see which signals shaped each preference (ratings, durations, Mode choices), so that the model is explainable.
53. As a listener, I want to pause or turn off learning, so that I can experiment without changing my Profile.
54. As a listener, I want to adjust how strongly personalisation influences the sound, so that I can balance familiarity and variety.
55. As a listener, I want to reset my Profile with confirmation, so that I can start fresh.

### Advanced sound design
56. As a desktop listener, I want a persistent, collapsible advanced panel beside the Listening view, so that I can sculpt the sound while still seeing the visualisation.
57. As a listener, I want per-Layer controls (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture) with level and mute, so that I can shape the mix.
58. As a listener, I want each Layer's key Parameters exposed with their safe ranges, so that I can fine-tune without being able to make harsh sound.
59. As a listener, I want modulation and space controls (movement depth/rate, stereo width, reverb/delay amount), so that I can shape motion and space.
60. As a listener, I want Parameter values shown precisely in the advanced panel (with units where meaningful), so that I can make deliberate adjustments.
61. As a listener, I want a "return to Mode defaults" action for advanced settings, so that I can always get back to the designed sound.
62. As a listener, I want to see when advanced settings differ from the Mode/Preset defaults, so that I know I've customised the sound.
63. As a mobile listener, I want advanced controls available in a bottom sheet with grouped sections, so that they're reachable without cluttering the main view.
64. As a listener, I want the macro controls and advanced Parameters to stay consistent (moving a macro visibly updates the Parameters it drives), so that the two levels of control never contradict each other.

### Settings
65. As a listener, I want settings for session timer visibility, control auto-hide delay, visualisation intensity/off, and reduced motion override, so that the UI suits me.
66. As a listener, I want a default sleep timer duration and fade-out length setting, so that Sleep Mode works how I like by default.
67. As a listener, I want an option to keep the screen awake while playing (where supported), so that the visualisation doesn't sleep mid-session if I want it.
68. As a listener, I want settings to persist locally, so that I don't reconfigure each time.
69. As a listener, I want an honest note about background playback limits on my browser, so that I'm not surprised when iOS pauses audio.

### Privacy and data
70. As a listener, I want a Privacy & data screen explaining what's stored, where (this device only) and why, so that I trust the app.
71. As a listener, I want to inspect my stored data in readable form, so that nothing is hidden.
72. As a listener, I want to export my data to a file, so that I can back it up or move it to another device myself.
73. As a listener, I want to import a previously exported file, with a preview and confirmation, so that transfers are safe.
74. As a listener, I want to delete all data with a clear confirmation, so that I can wipe AURA completely.
75. As a listener, I want the app to state plainly that data does not sync between devices, so that I'm not misled.

### Navigation and responsiveness
76. As a mobile listener, I want primary controls in the bottom thumb zone, so that I can use AURA one-handed.
77. As a mobile listener, I want secondary screens as bottom sheets I can swipe down to dismiss (with a visible close control too), so that navigation feels native.
78. As a mobile listener, I want the layout to respect notches, the home indicator and dynamic toolbars, so that nothing is clipped or hidden.
79. As a mobile listener, I want touch targets of at least 44×44 pt, so that controls are easy to hit.
80. As a listener, I want play/pause always reachable from any screen or sheet, so that I can stop sound instantly.
81. As a desktop listener, I want the layout to use wide screens well (visualisation centre, advanced panel side, secondary screens as panels), so that space isn't wasted or stretched.
82. As a listener, I want the browser back gesture/button to close the top sheet rather than leave the app, so that navigation is predictable.
83. As a listener, I want transitions between screens to be soft and slow-ish, consistent with the audio's calm, so that the app feels coherent.

### Accessibility and polish
84. As a keyboard user, I want every control reachable and operable by keyboard with a visible focus ring, so that I can use AURA without a pointer.
85. As a screen-reader user, I want all controls labelled and values announced (for example "Intensity, 40%"), so that I can operate AURA non-visually.
86. As a listener, I want text and controls to meet contrast requirements on the dark palette, so that the atmospheric design remains readable.
87. As a listener, I want keyboard shortcuts on desktop (space for play/pause, 1–4 for Modes), so that common actions are fast.
88. As a listener, I want typography and icons bundled locally, so that the UI looks right offline.
89. As a listener, I want engine errors (for example audio failing to start) shown as calm, actionable messages, so that I know what to do.
90. As a listener, I want the UI to never claim scientific or cognitive benefits, so that the product stays honest.

## Implementation Decisions

- **Composition root with injected dependencies**: the App is built from injected dependencies: the engine facade (via the UI adapter), the personalisation interface, and storage repositories (settings, favourites, session history, Profile, export/import). Production wiring uses the real engine and storage. Tests inject a recording fake engine and in-memory repositories. Nothing in the UI constructs these directly.
- **UI ↔ engine contract**: the UI reads only the facade's read-only state snapshot (subscribed through the adapter) and calls only facade methods: start, stop, set mode, set parameter, set layer level, and the Preset/Soundscape and sleep-timer entry points added in handoffs 2–3. If the UI needs something the facade lacks, extend the facade. Never reach into nodes.
- **Macro controls are a sound-design concept, not a UI concept**: intensity, texture and movement are engine-level macro Parameters whose mapping onto Layer Parameters is defined per Mode by sound design (handoff 3). The UI only sets the macro value. This keeps the "dragging a macro updates advanced Parameters" consistency (story 64) true by construction, because both read from the same snapshot. If handoffs 2–3 didn't deliver macros, add them to the engine rather than mapping in the UI.
- **UI-side parameter updates**: continuous controls send values as they move. Smoothing is the engine's job, not the UI's. The adapter coalesces updates to at most one per animation frame per Parameter, so the main thread isn't flooded.
- **Visualisation architecture**:
  - A pure **visual mapping** function turns an engine state snapshot (plus a time input and a reduced-motion flag) into a visual-parameter object: palette per Mode, flow speed, turbulence, density, brightness, spatial spread, breathing rate, etc. All of these change slowly, are bounded, and are smoothed over time.
  - A renderer draws flowing organic forms from those visual parameters. Prefer WebGL (a fragment shader for domain-warped noise or flow fields) with a Canvas 2D fallback. No visualisation dependency unless the dependency strategy records a clear benefit.
  - Audio-reactive input is limited to a slow, smoothed output-level envelope from the master meter. No spectral bars, and no per-frame FFT driving the visuals.
  - Rendering pauses on `visibilitychange`, caps frame rate (with a lower cap in Sleep Mode), lowers internal resolution on high-DPR or slow devices, and respects `prefers-reduced-motion` and the settings overrides. It never runs work on the audio thread.
- **Layout system**: one responsive layout with two arrangements. **Compact** (iPhone-sized, portrait): bottom control cluster and bottom sheets. **Wide** (desktop/tablet landscape): centred Listening view, a collapsible advanced side panel, and secondary screens as side or overlay panels. Use CSS (custom properties for the design tokens, container/media queries, `env(safe-area-inset-*)`, dynamic viewport units). No component library and no CSS-in-JS runtime.
- **Design tokens**: colour (dark navy, deep blue, muted violet, subtle cyan accent, plus per-Mode accent shifts), typography (one locally bundled variable font), spacing, radii, motion durations/easings (slow, soft) and z-layers, defined once as tokens. Every token pairing is checked against WCAG AA contrast.
- **Navigation model**: the Listening view is permanent, and secondary screens are overlays on top of it. Overlay state is reflected in the URL hash/history, so back closes the top overlay. No router dependency unless it clearly earns its place.
- **Auto-hide controls**: a small idle-state machine (`visible → fading → hidden`, reset by pointer, touch, key or focus). It is suppressed while focus is inside the controls, while an overlay is open, or when a screen reader is likely in use. The delay is configurable, and shorter in Sleep Mode.
- **Session lifecycle in the UI**: a Session starts on play and ends on stop, sleep-timer completion or app close. The session timer shows elapsed listening time (from the engine's playing state, not wall-clock alone). On Session end, record it through the session-history repository and offer an optional, dismissable rating prompt that never blocks.
- **Favourites model**: a favourite stores Mode, Preset id, macro values, and advanced Layer/Parameter overrides, with a name and timestamps. Loading one applies those values through the facade, and generative variation continues from a fresh seed.
- **Per-Mode macro memory**: the last-used macro values per Mode are persisted (small, non-sensitive, so local settings storage is fine) and restored when switching Mode.
- **Storage interfaces defined here, implemented in handoff 6**: settings, favourites, session history, Profile and data export/import are repository interfaces. This phase ships in-memory implementations (and a localStorage-backed settings store) so the UI is fully working. Handoff 6 swaps in IndexedDB without touching the UI.
- **Privacy & data screen** consumes a single data-management interface: summarise, inspect, export (a versioned JSON envelope), validate and preview import, apply import, and delete all. Cross-device limitations are stated in the copy.
- **Wake lock**: optional and settings-controlled. Use the Screen Wake Lock API where available, re-acquire it after visibility returns, and degrade silently where it's unsupported.
- **Error surface**: engine and storage errors are mapped to a small set of calm, actionable messages (audio blocked, needs a tap, audio device changed, storage unavailable). No raw stack traces.
- **Copy rules**: Mode descriptions describe sonic character only. No language implying measured or scientific effects anywhere.

## Testing Decisions

- **Seam 1: the App composition root (primary).** Render the whole App in Vitest browser mode (Chromium via Playwright, as in the foundation) with an injected recording fake engine and in-memory repositories. Drive it the way a user would, with accessible-role queries, taps, drags, keyboard and viewport resizing (compact vs wide). Assert on:
  - calls received by the fake engine facade (for example "selecting Relax calls set mode with Relax", "dragging intensity sends monotonically increasing macro values", "space toggles start/stop")
  - what the UI shows when the fake engine's state snapshot changes (Mode name, timer, sleep timer remaining, error messages, advanced Parameters following a macro change)
  - repository contents after user actions (favourite saved, Session recorded with duration, rating stored, import applied, data deleted)
  - layout behaviour (bottom sheet in compact, side panel in wide, back closes top overlay, controls auto-hide and return, auto-hide suppressed with focus inside)
  - accessibility (every control has an accessible name and value, keyboard reachability, focus visible)
- **Seam 2: the visual mapping function.** A pure function from a state snapshot (plus time and reduced-motion) to visual parameters. Test that outputs are always within bounds, that each Mode yields a distinct palette and motion profile, that higher movement gives faster/wider flow, that reduced motion clamps motion near zero, that paused settles to a calm state, and that small input changes give small output changes (no discontinuities). The renderer itself isn't pixel-tested.
- **What makes a good test**: it describes what a user does and sees, or what the engine is asked to do. It never inspects component internals, hooks, CSS class names or internal state. If the insides are restructured and behaviour is unchanged, tests still pass.
- **The fake engine** implements the real facade interface, records calls, and exposes a way to push state snapshots. One contract test runs the same small scenario against both the fake and the real engine (offline context), so the fake can't drift from the facade.
- **Prior art**: the foundation's offline-render engine tests and audio-assertion library (the facade seam). UI tests follow the same principle of one high seam with observable outcomes.
- **Manual checks, recorded in the development status document**: on a real iPhone (Safari), first-tap unlock, one-handed reach, safe areas, sheet swipe-dismiss, visual smoothness and battery feel over a 30-minute session. On desktop Chrome and Safari, the advanced panel, keyboard shortcuts, and a listening pass while dragging every control to confirm no audible steps. Also run a frame-time check confirming the visualisation causes no audio dropouts under load.

## Out of Scope

- Implementing new sound design, Layers or macro mappings: handoffs 2–3. This phase only consumes them, though it may add missing facade entry points.
- The personalisation algorithm itself: handoff 4. This phase only presents and controls it.
- IndexedDB persistence, PWA install, service worker, offline caching and full audio-lifecycle handling (interruptions, device changes, backgrounding): handoff 6. This phase uses in-memory/localStorage implementations behind the interfaces and only surfaces lifecycle states the engine already reports.
- Cross-browser QA matrix and formal accessibility audit: handoff 7.
- Onboarding flows, accounts, sharing, social features or cloud sync of any kind.
- Media Session / lock-screen controls: worth revisiting in handoff 6 alongside background behaviour.

## Further Notes

- **Design challenge, the main controls list is long.** The handoff lists eight elements for the main screen (branding, environment, visualisation, play/pause, timer, Mode selector, intensity, texture, movement, volume). Shown all at once, that's the cluttered player the brief warns against. The decision here is to show play/pause, Mode and Soundscape name, and timer by default, and keep the macros plus volume in a compact cluster that reveals on interaction. On iPhone, they expand from the bottom cluster. Master volume is secondary, because most people use hardware volume.
- **Design challenge, the visualisation must not cost sound quality.** WebGL on the main thread can't directly glitch AudioWorklet audio, but heavy GPU/CPU load on low-end phones can still starve the audio thread. That's why frame-rate caps, resolution scaling and pause-on-hidden are requirements, not polish.
- **Design challenge, macro vs advanced controls.** If the UI mapped macros itself, the advanced panel and macros would drift apart and personalisation would have two sources of truth. Keeping macros in the engine is a little more upfront work but avoids that permanently.
- Never claim scientific effects. Never claim a feature works because its screen exists. Each screen counts as done only when its seam-1 tests pass and its manual check is recorded.
- Update the changelog and development-status document as each screen lands.

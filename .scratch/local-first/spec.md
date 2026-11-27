# Spec: AURA Local-First, Offline and Audio Lifecycle (Handoff 6)

Status: ready-for-agent

Source: `plan/handoff-6.md`, governed by `instruction.md`. Builds on `.scratch/foundation/spec.md` and on whatever handoffs 2–5 have delivered by the time this phase starts.

## Problem Statement

I want AURA to be something I can rely on every day, like a native app, without a server or an account. Right now nothing survives a reload: my preferences, presets, ratings, session history and personal sound profile have nowhere durable to live. The app doesn't work without a network, and I can't install it on my phone. On top of that, the real world keeps breaking playback. iOS Safari stays silent until I tap, mutes Web Audio when the silent switch is on, and cuts audio when a call comes in or the screen locks. Headphones get unplugged. Bluetooth devices swap. Tabs get backgrounded and killed. When any of that happens, I currently get silence with no explanation, a loud or abrupt restart, or a session that's simply lost. I also want to know exactly what data is stored about me, to be able to take it to another device myself, and to wipe it, without the app ever implying it syncs anywhere.

## Solution

AURA becomes a fully local-first, installable Progressive Web App:

- **Local Store**: one domain-level storage module backed by IndexedDB. It holds preferences, presets, session history, feedback and the personal sound profile, with versioned schemas and migrations. localStorage is kept for a handful of small, non-sensitive UI conveniences.
- **Data controls**: a privacy and data screen that explains in plain language what is stored, where, and what that means across devices. It shows storage usage and persistence status, and offers export to a single file, validated import, and scoped reset.
- **Offline PWA**: the whole application shell is precached, including fonts, icons, AudioWorklet modules and any audio assets. After the first visit AURA starts and plays fully offline, with no external requests at all. It can be installed on Chromium browsers and through Add to Home Screen on iOS. App updates never interrupt a listening session.
- **Audio Lifecycle controller**: a module that sits between the UI and the engine facade and owns the live audio context. It handles autoplay unlock, suspension and interruption, resume-with-fade, output-device changes, backgrounding, lock-screen controls, battery-aware behaviour, and single-tab playback. When the browser stops audio, the app tells the user honestly and offers one-tap resume. It never promises background playback that the platform doesn't allow.

## User Stories

### Storage

1. As a listener, I want my preferences to persist across reloads and restarts, so that AURA is set up the way I like every time I open it.
2. As a listener, I want presets I've saved to still be there next time, so that I can return to soundscapes I love.
3. As a listener, I want my session history recorded locally, so that I can see when and how long I've listened.
4. As a listener, I want a session's duration still recorded if the tab is killed or the phone discards the page, so that history reflects real listening and not just sessions I stopped cleanly.
5. As a listener, I want my ratings and feedback stored durably, so that personalisation keeps learning across days and weeks.
6. As a listener, I want my personal sound profile stored durably, so that adaptive behaviour doesn't reset whenever the browser restarts.
7. As a developer, I want one Local Store interface with domain-level operations (not raw key/value access), so that personalisation, UI and lifecycle code never touch IndexedDB directly.
8. As a developer, I want every stored record type to have a schema version and forward migrations, so that future phases can change data shapes without losing a user's history.
9. As a developer, I want writes that span several record types to be atomic, so that a crash or tab kill never leaves a half-written profile.
10. As a developer, I want localStorage limited to small, non-sensitive UI conveniences (for example last-viewed screen or a reduced-motion override), so that nothing personal sits in synchronous, unstructured storage.
11. As a listener, I want AURA to keep working if storage is unavailable (for example a private window), with a clear note that nothing will be saved, so that I can still listen.
12. As a listener, I want a clear, calm message if storage fills up or a write fails, so that I'm not silently losing data.
13. As a listener, I want AURA to ask the browser to keep my data persistent where that's supported, so that my profile is less likely to be evicted automatically.
14. As a listener on iOS, I want to be told that Safari may clear data for web apps that aren't installed and haven't been used for a while, and that installing to the Home Screen and exporting regularly protects it, so that I'm not surprised by a lost profile.
15. As a developer, I want a second open tab not to block a schema upgrade or corrupt data, so that multi-tab use is safe.
16. As a developer, I want any interim persistence from earlier phases migrated into the Local Store on first run without changing personalisation behaviour, so that nobody loses data when this phase lands.

### Data controls and privacy

17. As a listener, I want a privacy and data screen that explains in plain language what AURA stores and that all of it stays on this device, so that I trust the app.
18. As a listener, I want to see how much storage AURA is using and whether persistence was granted, so that I understand the state of my data.
19. As a listener, I want an explicit statement that my data does not sync between devices or browsers, so that I don't assume my phone and laptop share a profile.
20. As a listener, I want to export all my data to a single file, so that I have a backup and can move my profile myself.
21. As a listener on iPhone, I want export to work through the share sheet or the Files download, so that I can actually save the file on iOS.
22. As a listener, I want to import a previously exported file on another device or browser, so that I can transfer my profile without any cloud service.
23. As a listener, I want an import to be fully validated before anything is changed, so that a corrupt or wrong file can never damage my current data.
24. As a listener, I want a clear explanation if an import file is from a newer version of AURA, invalid, or not an AURA file, so that I know what went wrong.
25. As a listener, I want to see what an import contains (counts of presets, sessions, ratings, export date) and confirm before it replaces my data, so that I don't overwrite things by accident.
26. As a listener, I want to reset just my personalisation profile, or everything, so that I can start learning again without losing presets if I choose.
27. As a listener, I want reset to require an explicit confirmation and to offer an export first, so that I can't wipe my data with a stray tap.
28. As a listener, I want the app to return to a clean, working default state immediately after reset, so that I don't need to reload.

### Offline and PWA

29. As a listener, I want AURA to open and play with no network connection after my first visit, so that I can use it on a plane or with no signal.
30. As a listener, I want to install AURA on my phone's home screen and on desktop Chromium, so that it launches like an app.
31. As a listener on iOS Safari, I want a short, dismissible explanation of how to Add to Home Screen, shown only where it applies, so that I can install even though iOS has no install prompt.
32. As a listener on Chromium, I want an unobtrusive install option in settings rather than a nagging banner, so that the calm experience isn't interrupted.
33. As a listener, I want the installed app to open full-screen with AURA's dark navy theme colour, icon and splash, so that it feels premium and native.
34. As the owner, I want every font, icon, AudioWorklet module and audio asset served from the app itself and precached, so that no feature quietly needs the network.
35. As the owner, I want the production build to make zero requests to external origins, so that privacy and offline claims are actually true.
36. As a listener, I want a new version of AURA never to reload or swap code while I'm listening, so that an update never cuts my soundscape.
37. As a listener, I want to be offered an available update at a calm moment (when not playing, or on next launch), so that I get improvements without disruption.
38. As a listener, I want the app to tell me plainly if it is running offline, only where that matters, so that I'm not confused, without any implication that it needs a connection.
39. As a developer, I want old precaches cleaned up after an update, so that storage doesn't grow with every release.

### Audio lifecycle

40. As a listener, I want playback to start on my first tap even on iOS Safari, so that autoplay restrictions never leave me with a silent play button.
41. As a listener on iPhone, I want AURA to play even when the ring/silent switch is on, where the browser allows it, so that a muted ringer doesn't mute my soundscape.
42. As a listener, I want audio to fade back in smoothly after any interruption, never jump back at full level, so that resuming is as gentle as starting.
43. As a listener, I want a clear "tap to resume" state when the browser has suspended or interrupted audio (phone call, Siri, another app taking audio), so that I understand why it went quiet and can continue in one tap.
44. As a listener, I want the play/pause control and engine state always to match what I actually hear, so that the UI never claims to be playing when it's silent.
45. As a listener, I want AURA to react safely when my output device changes (headphones unplugged, Bluetooth disconnects or connects), so that audio doesn't suddenly blast from my phone speaker in public.
46. As a listener, I want to choose whether a device change pauses playback or continues, so that the behaviour fits how I listen.
47. As a listener, I want lock-screen and media-key controls (play/pause) with AURA's name and current mode shown, where the platform supports the Media Session API, so that I can control playback without opening the app.
48. As a listener on desktop, I want playback to continue when I switch tabs or minimise the window, so that AURA works as background audio while I work.
49. As a listener on mobile, I want an honest explanation that the browser may pause audio when the screen locks or the app is backgrounded, so that I'm not promised something the platform prevents.
50. As a listener, I want the sleep timer and fade-out still to end the session correctly if the page was backgrounded, so that Sleep mode behaves predictably.
51. As a listener, I want an active session to be checkpointed when the page is hidden, so that history survives the OS discarding the page.
52. As a listener, I want only one AURA tab or window to play at a time, so that two soundscapes never stack.
53. As a listener on battery, I want the audio context suspended when nothing is playing, so that AURA doesn't drain power while idle.
54. As a listener on battery, I want the visualisation to stop rendering while the app is hidden, so that hidden animation doesn't waste power.
55. As a listener on an older or low-power device, I want a battery-saver option that lowers the engine's processing cost while keeping the sound smooth and recognisably AURA, so that I can listen longer.
56. As a developer, I want the live audio context created with a playback-oriented latency hint, so that the engine trades unneeded low latency for lower CPU and power.
57. As a developer, I want every lifecycle transition (unlock, suspend, interrupt, resume, device change, hide, show, dispose) to go through the Audio Lifecycle controller, so that the UI reads one coherent playback state and never pokes the audio context directly.
58. As a developer, I want a closed or broken audio context to be replaced transparently (engine rebuilt with the same mode and parameters) on the next user gesture, so that the app recovers instead of staying silent until a reload.
59. As the owner, I want behaviour verified on iOS Safari and on a Chromium browser (desktop and Android), recorded in a device test log, so that lifecycle claims are tested, not assumed.
60. As the owner, I want known platform limitations recorded in the development-status document and shown in the app's help text, so that expectations stay honest.

## Implementation Decisions

### Modules

- **Local Store (new, deep module)**: the only code that touches IndexedDB. It exposes domain-level operations grouped by record type:
  - preferences: get, update
  - presets: list, get, save, delete
  - sessions: begin, checkpoint, end, list
  - feedback: add, list
  - profile: get, save
  - whole-store operations: export a snapshot, validate an import, apply a validated import, reset with a scope (profile-only or everything), and a status report (available or not, persistence granted, usage estimate, schema version).

  Personalisation (handoff 4) and the UI depend on this interface only. It is created through a factory that can return an in-memory implementation with the same interface when IndexedDB is unavailable. Status reports which implementation is active.
- **Audio Lifecycle controller (new, deep module)**: owns the live audio context and the engine instance. It takes the engine factory and a platform-signals adapter as injected dependencies. The adapter covers document visibility, page lifecycle (pagehide, freeze), audio-context state changes, media device changes, Media Session actions, cross-tab messages, and timers. The controller exposes a small interface: request play (must be called from a user gesture), request pause, current playback state, subscribe to state, set battery saver, set device-change policy, and dispose. It is the only module that creates, resumes, suspends or closes the live context. It stays DOM-free except through the injected adapter, so the engine's no-DOM rule is untouched.
- **Engine facade (existing)**: unchanged contract, with one addition. A quality tier setter (normal, battery saver) is applied through the same smoothed, click-free path as other parameters, so a tier switch is inaudible apart from the reduced detail. What each tier reduces (voice count, reverb density, worklet oversampling, modulation rate) is a sound-design decision for the engine owner, within the performance budget recorded in the architecture document.
- **PWA shell**: web app manifest, icons (including maskable and Apple touch icon), and a service worker generated at build time.
- **UI**: a privacy and data screen, install guidance, update-available prompt, resume prompt, device-change prompt and storage warnings. Everything reads state from the Local Store and the Audio Lifecycle controller through the existing UI adapter pattern.

### Storage

- IndexedDB, with the `idb` wrapper (about 1 KB, promise-based, no runtime dependencies) as the only new runtime dependency. Raw IndexedDB event handling was considered; the wrapper is justified because it removes a large class of transaction-lifetime bugs at negligible size. This is to be recorded in the dependency strategy.
- One database with an object store per record type: preferences, presets, sessions, feedback, profile, and a meta store for schema version and migration log. Upgrades run versioned migration steps in order. On a versionchange event the open connection closes itself so other tabs never block an upgrade.
- Sessions are written at begin, checkpointed periodically (about every 30 seconds while playing) and on page hide, and closed at end. A session left open by a killed page is closed on next launch using its last checkpoint as the end time. History therefore never claims more listening than actually happened.
- Persistent storage is requested at a meaningful moment (first saved preset or first session end, not on first load). The result is shown in status.
- localStorage holds only small UI conveniences, behind a typed accessor with try/catch, and the app renders correctly when it's empty or throws.
- Quota and write errors surface as a typed error from the Local Store. The UI shows a calm warning. Playback is never interrupted by a storage failure.

### Export / import format

- A single JSON file named with the date, for example `aura-profile-2026-11-27.json`. Its envelope holds a format identifier, schema version, app version, export timestamp, and one section per record type. It contains no device identifiers.
- Import is two-phase. First, validate: parse, check the format identifier, reject newer schema versions with a clear message, migrate older versions in memory, and type-check every record with hand-written guards (no schema library dependency). Then apply: replace all record types in one transaction after the user confirms a summary.
- Import replaces rather than merges. Merging preference weights from two devices has no well-defined meaning and would quietly distort the profile. This trade-off is to be recorded in an ADR.
- Export uses the Web Share API with a file where supported (iOS), and otherwise a Blob download.

### Offline / PWA

- The service worker is generated with `vite-plugin-pwa` (Workbox) as a dev-only build dependency. It precaches every hashed build asset, including fonts, icons and AudioWorklet module files, which must be importable offline, plus any impulse responses or samples added in handoffs 2–3. A hand-written service worker was considered. It was rejected because keeping a precache list in sync with hashed assets by hand is error-prone. To be recorded in the dependency strategy.
- Update strategy: prompt, never auto-skip-waiting. A waiting worker activates only when the user accepts the update prompt, and the prompt is only offered while playback is stopped, or else on next launch. Outdated precaches are cleaned up on activation.
- The production build must contain no references to external origins. A test enforces this.
- iOS install guidance appears only in iOS Safari when not running standalone. The Chromium install option uses a deferred install prompt and lives in settings.

### Audio lifecycle

- Playback state model exposed by the controller: `idle`, `starting`, `playing`, `pausing`, `paused`, `interrupted` (the browser or OS stopped audio; needs a gesture), `device-changed` (paused by device-change policy) and `unavailable` (Web Audio unsupported, or the context couldn't be created). The UI renders only from this state.
- Autoplay: the live context is created or resumed inside the user gesture handler. If resume doesn't result in a running state, the controller reports `interrupted` instead of claiming `playing`.
- iOS: where the Audio Session API exists, the audio session type is set to playback so the silent switch doesn't mute output. Safari's non-standard `interrupted` context state is treated as an interruption.
- Resume always goes through the engine's start fade. An interruption can't be faded out, because the OS cuts audio, but resume is always faded in.
- Device change: on a media device change during playback, the default policy fades to `device-changed` with one-tap resume. A setting switches this to "continue". Pausing is the default because the web can't tell a headphone disconnect from a new connection, and pausing is the safer failure. To be recorded in an ADR.
- Media Session: metadata shows AURA and the current mode. Play and pause actions map to request play and request pause.
- Backgrounding: on desktop, nothing changes when hidden. On mobile, no keep-alive tricks are relied on. Routing Web Audio through a media element to extend background playback may be explored as a capability-detected enhancement, but only if it's verified on device, and the app never promises background playback either way.
- Sleep timer: timer deadlines are stored as absolute timestamps. On becoming visible again, the controller reconciles. If the deadline passed while the page was frozen, the session ends and is recorded with the correct end time; it doesn't resume and play on.
- Single-tab playback: a BroadcastChannel message on play makes any other playing AURA tab fade to `paused`.
- Battery: the live context uses latency hint `playback`. After a stop fade completes, the context is suspended. The visualisation stops when hidden. Battery saver selects the engine's reduced quality tier. Screen Wake Lock is deliberately not used.
- Recovery: if the context closes or errors, the controller discards it and rebuilds the context and engine on the next gesture, restoring mode and parameters from the last snapshot.

### Glossary

New terms for `GLOSSARY.md`: **Local Store**, **Audio Lifecycle controller** (kept deliberately distinct from **Session**, which means a listening session), **Playback state**, **Export file**, **Quality tier**, **Device-change policy**.

## Testing Decisions

- **What a good test looks like**: it exercises external behaviour through a seam and asserts outcomes a user or a dependent module would see, such as data read back, playback state reported, or output audio. Tests never inspect object stores, internal nodes or private fields. They are deterministic: fixed seed, fake clock, scripted platform signals.
- **Seam 1: Local Store**, tested in Vitest browser mode against the browser's real IndexedDB (no fake-indexeddb polyfill, consistent with the foundation's real-browser testing ADR). Each test uses a uniquely named database. Cases:
  - round-trip of every record type
  - preferences and presets survive closing and reopening the store
  - migrations from every earlier schema version produce valid current data
  - export → import into a fresh store gives identical data
  - invalid, foreign, truncated and newer-version files are rejected with the right error and leave existing data untouched
  - import is atomic, so a failure partway applies nothing
  - reset(profile) keeps presets, and reset(everything) empties all stores
  - an unclosed session is closed at its last checkpoint on reopen
  - a versionchange from a second connection doesn't block an upgrade
  - the in-memory fallback passes the same contract suite (one shared contract test run against both implementations).
- **Seam 2: Audio Lifecycle controller**, created with a fake platform-signals adapter and a real engine on an offline context (or an engine double when only state transitions matter). Cases:
  - play without a running context reports `interrupted`, not `playing`
  - an interruption followed by a gesture resumes through a fade, checked through the existing audio assertions for no discontinuity
  - a device change under each policy
  - a second tab's play message pauses this one
  - a sleep-timer deadline passing while frozen ends the session with the correct time
  - hide during playback checkpoints the session
  - stop suspends the context once the fade completes
  - battery-saver switching is click-free
  - a closed context is rebuilt with mode and parameters restored.
- **Seam 3: Built app**, Playwright against the production preview server. Cases:
  - the manifest is valid and installability criteria are met in Chromium
  - after the first load, going offline and reloading boots the app and starts audio with a non-silent output check
  - no requests go to external origins during load and playback
  - every built asset, including AudioWorklet modules and fonts, is in the precache manifest
  - a newer service worker waits and doesn't activate while playing.

  A WebKit Playwright run is a useful smoke test but isn't treated as iOS verification.
- **Manual device verification** (required, logged in the device test log in the development-status document): iOS Safari, both in a tab and installed to the Home Screen, plus Chromium on desktop and Android. Covers first-tap unlock, silent switch, phone call or Siri interruption, lock screen, backgrounding, AirPods connect and disconnect, offline launch, install, export via share sheet, import, reset, and update prompt. Anything not verified on device is listed as unverified, not claimed.
- **Prior art**: the foundation's offline-render harness and audio-assertion library (seam: engine facade) are reused for every audible lifecycle assertion. Seams 1–3 are new and become prior art for handoffs 7–8.

## Out of Scope

- Any cloud sync, accounts, server or remote backup. Transfer between devices is manual export/import only.
- Merge-on-import.
- Background-playback guarantees on mobile, plus keep-alive hacks that aren't verified on device.
- Screen Wake Lock.
- Personalisation algorithms (handoff 4) and the visual design of the new screens beyond fitting the existing UI language (handoff 5). This phase supplies their storage and lifecycle plumbing.
- Full cross-browser QA matrix and accessibility audit (handoff 7). This phase only verifies its own features on iOS Safari and Chromium.
- Choosing an output device from inside the app (setSinkId).

## Further Notes

- `instruction.md` takes priority. Every lifecycle path must preserve the listening experience: no clicks, no full-level restarts, and no silent "playing" state.
- Never claim scientific effects, and never imply cross-device sync anywhere in the data screen copy.
- Platform behaviour (especially iOS background audio, storage eviction and Audio Session API support) changes between OS releases. Record the OS and browser versions tested in the device test log.
- New ADRs expected: import replaces rather than merges, the device-change default policy, the service-worker update strategy, and `idb` / `vite-plugin-pwa` in the dependency strategy.
- Handoffs 2–5 don't yet have specs in `.scratch/`. If they land with different interim persistence or UI adapter shapes, adapt the migration (story 16) and UI wiring to match, rather than changing their behaviour.

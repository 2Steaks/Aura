# 07: Audio Lifecycle controller tracer

**What to build:** Playback state in the UI always matches what the listener hears. Play works on the first tap, even on iOS Safari and with the silent switch on where supported. When the browser or OS stops audio, the app shows "tap to resume" instead of a silent "playing". Resuming always fades in. A broken audio context recovers on the next tap instead of needing a reload. Source: `.scratch/local-first/spec.md`.

**Blocked by:** None (can start immediately)

**Status:** done (manual check pending)

- [x] Audio Lifecycle controller owns the live audio context and engine instance; created with an injected engine factory and platform-signals adapter; the only module that creates, resumes, suspends or closes the live context; DOM-free apart from the adapter
- [x] Interface: request play (from a gesture), request pause, current playback state, subscribe, dispose
- [x] Playback state model: idle, starting, playing, pausing, paused, interrupted, device-changed, unavailable; UI renders only from this state via the UI adapter
- [x] Live context created with latency hint `playback`, inside the gesture handler; if it isn't running afterwards, state is `interrupted`, never `playing`
- [x] Safari's non-standard `interrupted` context state and other suspensions map to `interrupted`, with a tap-to-resume prompt
- [x] Resume always goes through the engine's start fade
- [x] Audio Session type set to playback where the API exists
- [x] Closed or errored context discarded and rebuilt on next gesture, with mode and parameters restored from the last snapshot
- [x] Tests (fake adapter, real engine on an offline context where audio matters): play without a running context reports interrupted; interruption then gesture resumes with no discontinuity (existing audio assertions); closed context rebuilt with mode and parameters restored; dispose is safe twice
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: The engine host from UI ticket 01 already owned the context, unlocked it in the tap with latency hint `playback` and the Audio Session set to playback, and reported problems; it is now the controller, with a `playback` state the UI renders from, `interrupt()` on the engine so resumes fade in, and closed-context recovery. Platform signals are still read by polling the context's state; ticket 08 adds the adapter for device changes, Media Session and other tabs.

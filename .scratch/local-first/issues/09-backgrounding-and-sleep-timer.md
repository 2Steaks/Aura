# 09: Backgrounding and sleep timer reconciliation

**What to build:** AURA behaves predictably when hidden. Desktop playback carries on in the background. Hidden pages checkpoint the session so history survives the OS discarding them. A sleep timer that expires while the page was frozen ends the session at the right time instead of playing on. Nothing wastes power while idle or hidden.

**Blocked by:** 03, 07

**Status:** done (manual check pending)

- [x] Page hide during playback checkpoints the active session
- [x] Desktop: no change in playback when hidden
- [x] Sleep-timer deadlines stored as absolute timestamps; when the page becomes visible again, if the deadline passed while frozen, the session ends and is recorded with the correct end time
- [x] Context suspended after a stop fade completes
- [x] Visualisation stops rendering while hidden
- [x] No keep-alive hacks relied on; mobile background behaviour explained honestly in help text
- [x] Tests (fake adapter, fake clock): hide during playback checkpoints the session; a deadline passing while frozen ends the session with the correct time; stop suspends the context once the fade completes
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: The engine's timer runs on the audio clock, which stops while a page is frozen, so the controller also keeps the deadline on the wall clock and ends playback (short fade) when it finds it passed; the session's end is clamped to the deadline (`endSession(..., at)`). Suspending after the stop fade uses the snapshot's new `silentAt`. Checkpoints on hide and the visualisation pausing came from earlier tickets.

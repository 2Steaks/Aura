# 09: Backgrounding and sleep timer reconciliation

**What to build:** AURA behaves predictably when hidden. Desktop playback carries on in the background. Hidden pages checkpoint the session so history survives the OS discarding them. A sleep timer that expires while the page was frozen ends the session at the right time instead of playing on. Nothing wastes power while idle or hidden.

**Blocked by:** 03, 07

**Status:** ready-for-agent

- [ ] Page hide during playback checkpoints the active session
- [ ] Desktop: no change in playback when hidden
- [ ] Sleep-timer deadlines stored as absolute timestamps; when the page becomes visible again, if the deadline passed while frozen, the session ends and is recorded with the correct end time
- [ ] Context suspended after a stop fade completes
- [ ] Visualisation stops rendering while hidden
- [ ] No keep-alive hacks relied on; mobile background behaviour explained honestly in help text
- [ ] Tests (fake adapter, fake clock): hide during playback checkpoints the session; a deadline passing while frozen ends the session with the correct time; stop suspends the context once the fade completes
- [ ] Typecheck, lint, tests and build pass

# 09: Learning controls and reset

**What to build:** I have explicit control over learning. I can pause all learning while still hearing my profile, switch personalisation off to hear the pure designed default, mark the current session "don't learn from this", reset one mode, or wipe everything with a clear confirmation.

**Blocked by:** 04

**Status:** implemented (manual browser check PENDING)

- [x] Personalisation settings stored in IndexedDB: learning on/off, personalisation applied on/off
- [x] Learning off: events are not recorded as signals (sessions are still recorded in history), and the existing bias is still served
- [x] Personalisation applied off: zero bias is served, without discarding the profile
- [x] Don't-learn-this-session excludes that session's signals from the profile
- [x] Reset mode deletes that mode's signals; reset all deletes all events, sessions, favourites and settings
- [x] Shell exposes the toggles, don't-learn-this-session, reset mode, and reset all with confirmation
- [x] Facade tests: each toggle behaves as above; reset mode leaves other modes untouched; after reset all, every store is confirmed empty and the bias is zero

## Comments

**2026-11-28, implemented.**

- **Settings.** Stored in IndexedDB (database version 4, a `settings` store).
- **Learning off.** Signals are dropped at record time. Sessions and favourites are kept with `learn: false` / `signal: false`; controls (bans, undo, lock) still apply.
- **Personalisation off.** A neutral bias and no anchor visits; the profile itself is still queryable.
- **Excluded sessions.** Their events and votes are filtered out of every fold (dimensions, textures, anchors).
- **Resets.** Reset Mode is one transaction over events, sessions and favourites. Reset all clears every store, settings included.
- **Carry-over and Mode resets.** Resetting one Mode removes only its own evidence, but other Modes lose the gentle carry-over from it. That's expected, and documented.
- **Not done:** the manual check in the browser.

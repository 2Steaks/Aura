# 06: Session timer, Session recording and history

**What to build:** An understated session timer on the Listening view (hideable via Settings) showing elapsed listening time, based on the engine's playing state. A Session starts on play and ends on stop, sleep-timer completion or app close, and is recorded through the session-history repository with date, Mode, Soundscape and duration. When a Session ends, an optional, dismissable rating prompt appears that never blocks. A Session history overlay lists past Sessions and lets you resume a Session's Soundscape, rate it later or delete the entry. Source: `.scratch/ui-experience/spec.md`.

**Blocked by:** 05

**Status:** done (manual check pending)

- [x] Session timer reflects listening time from the playing state and respects the visibility setting
- [x] Session recorded on stop and on app close (pagehide/visibility), with date, Mode, Soundscape and duration
- [x] Optional rating prompt at Session end that can be dismissed and never blocks controls; ratings are passed to the personalisation interface
- [x] Session history overlay: list, resume (applies the Soundscape through the facade), rate later, delete
- [x] App-root tests: play → advance time → stop records a Session with the right duration; rating is stored; deleting removes the entry; resume calls the facade correctly
- [x] Typecheck, lint, tests and build pass; changelog and development status updated

## Comments

- 2026-11-28: Implemented. The session-history repository is the personalisation facade, which gained `startSession(mode, preset)`, `endSession(id, reason, snapshot)`, `touchSession` (a heartbeat every minute while playing) and `rateSession` (rating a past session as heard at its end). Closing the page ends a session as `unexpected` where the browser lets the write finish; otherwise the heartbeat gives the recovered session its real length. The prompt only follows sessions of two minutes or more and leaves after 20 s. The header's Settings button became a Menu listing the screens built so far.

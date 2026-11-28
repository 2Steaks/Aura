# 04: Sessions, history and applying the bias at session start

**What to build:** AURA keeps a local history of my sessions (date, mode, duration, how it ended, feedback given) and learns gently from how I use it. Long completed sessions count as a mild positive; very short abandoned ones count as a weak negative. Sessions ended by the sleep timer or an interruption are never held against a soundscape. Personalisation is applied when a session starts and changes only slowly during it. I can delete a session, which also removes its influence.

**Blocked by:** 03

**Status:** implemented (manual browser check PENDING)

- [x] Facade records mode selections and session start/end with an end reason (user stop, sleep timer, interruption/system, unexpected)
- [x] Session record written at start and updated at end; a session left open by a closed tab is later recovered as "ended unexpectedly" and carries no negative weight
- [x] Duration signals weighted as the weakest inputs, per the evidence-model constants
- [x] Store port gains delete-by-session; deleting a session removes its events and its influence on the profile
- [x] Bias is computed and applied at session start; during a session, it's re-applied at most occasionally, through slow transitions only
- [x] Shell shows a basic session history list with delete
- [x] Facade tests: each end reason produces the expected (or neutral) effect; crash recovery leaves a recoverable record; deleting a session gives a profile identical to one where that session never happened
- [x] Engine test: re-applying a changed bias mid-session produces no discontinuity and no abrupt level change

## Comments

**2026-11-28, implemented.**

- **Session records.** Stored in their own IndexedDB store (database version 2). Written at start with the lean in force, completed at the end with a reason. Open sessions are recovered as `unexpected` at the next start.
- **Votes.** The model now folds votes from events and sessions together. A session votes on its leaned dimensions: long and completed confirms the lean (0.3), short and stopped by the listener opposes it (0.15). Nothing else counts.
- **Deleting.** In-session feedback carries the session id, and `deleteSession` removes the session and its events in one transaction.
- **Re-application (app adapter).** At session start; during a session at most once every 60 s (`REAPPLY_INTERVAL_MS`), each change gliding in through the macros.
- **Interruption detection.** The `interruption` reason exists and is honoured, but nothing detects interruptions yet: that's the audio lifecycle in handoff 6. A closed tab is already handled, as `unexpected`.
- **Not done:** the manual check in the browser (start, tap, stop, see the history, delete a session).

# 04: Sessions, history and applying the bias at session start

**What to build:** AURA keeps a local history of my sessions (date, mode, duration, how it ended, feedback given) and learns gently from how I use it. Long completed sessions count as a mild positive; very short abandoned ones count as a weak negative. Sessions ended by the sleep timer or an interruption are never held against a soundscape. Personalisation is applied when a session starts and changes only slowly during it. I can delete a session, which also removes its influence.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Facade records mode selections and session start/end with an end reason (user stop, sleep timer, interruption/system, unexpected)
- [ ] Session record written at start and updated at end; a session left open by a closed tab is later recovered as "ended unexpectedly" and carries no negative weight
- [ ] Duration signals weighted as the weakest inputs, per the evidence-model constants
- [ ] Store port gains delete-by-session; deleting a session removes its events and its influence on the profile
- [ ] Bias is computed and applied at session start; during a session, it's re-applied at most occasionally, through slow transitions only
- [ ] Shell shows a basic session history list with delete
- [ ] Facade tests: each end reason produces the expected (or neutral) effect; crash recovery leaves a recoverable record; deleting a session gives a profile identical to one where that session never happened
- [ ] Engine test: re-applying a changed bias mid-session produces no discontinuity and no abrupt level change

# 09: Learning controls and reset

**What to build:** I have explicit control over learning. I can pause all learning while still hearing my profile, switch personalisation off to hear the pure designed default, mark the current session "don't learn from this", reset one mode, or wipe everything with a clear confirmation.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] Personalisation settings stored in IndexedDB: learning on/off, personalisation applied on/off
- [ ] Learning off: events are not recorded as signals (sessions are still recorded in history), and the existing bias is still served
- [ ] Personalisation applied off: zero bias is served, without discarding the profile
- [ ] Don't-learn-this-session excludes that session's signals from the profile
- [ ] Reset mode deletes that mode's signals; reset all deletes all events, sessions, favourites and settings
- [ ] Shell exposes the toggles, don't-learn-this-session, reset mode, and reset all with confirmation
- [ ] Facade tests: each toggle behaves as above; reset mode leaves other modes untouched; after reset all, every store is confirmed empty and the bias is zero

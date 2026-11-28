# 08: Profile view: explanations, undo and lock

**What to build:** I can see my personal sound profile per mode, with every learned preference explained in plain language and the evidence behind it ("Less movement in Sleep, based on 5 ratings and 3 adjustments over the last 3 weeks"), with its confidence. I can undo a single wrong inference, or lock a dimension I'm happy with so AURA stops adjusting it.

**Blocked by:** 03

**Status:** implemented (manual browser check PENDING)

- [x] Facade profile view: per mode and dimension, the direction, confidence, evidence summary (counts by signal type, time span) and a generated plain-language explanation
- [x] Undo stores an override event that cancels a dimension's learned bias up to that point; later evidence learns afresh
- [x] Lock freezes a dimension at its current bias; locked dimensions ignore new evidence until unlocked
- [x] Shell shows the profile view with per-dimension undo and lock
- [x] Facade tests: explanation counts match the recorded events; undo returns the bias to zero, after which new evidence builds again; lock holds the bias steady through new evidence
- [x] Copy test: explanation text describes sound characteristics only and contains no claims about focus, sleep, mood or wellbeing

## Comments

**2026-11-28, implemented.**

- **Code.** `src/personalisation/profile.ts` (view and wording); undo and lock are events folded as overrides in `model.ts`.
- **Undo** cancels the Mode's own votes and the carry-over, so the bias returns to exactly 0.
- **Lock** freezes the value (no decay). Votes made while locked never count.
- **Ordering.** Overrides compare log order when timestamps tie (found by the lock test).
- **Copy test.** Sweeps every explanation, with the Mode names removed, for claim words.
- **Not done:** the manual check in the browser.

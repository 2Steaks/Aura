# 08: Profile view: explanations, undo and lock

**What to build:** I can see my personal sound profile per mode, with every learned preference explained in plain language and the evidence behind it ("Less movement in Sleep, based on 5 ratings and 3 adjustments over the last 3 weeks"), with its confidence. I can undo a single wrong inference, or lock a dimension I'm happy with so AURA stops adjusting it.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Facade profile view: per mode and dimension, the direction, confidence, evidence summary (counts by signal type, time span) and a generated plain-language explanation
- [ ] Undo stores an override event that cancels a dimension's learned bias up to that point; later evidence learns afresh
- [ ] Lock freezes a dimension at its current bias; locked dimensions ignore new evidence until unlocked
- [ ] Shell shows the profile view with per-dimension undo and lock
- [ ] Facade tests: explanation counts match the recorded events; undo returns the bias to zero, after which new evidence builds again; lock holds the bias steady through new evidence
- [ ] Copy test: explanation text describes sound characteristics only and contains no claims about focus, sleep, mood or wellbeing

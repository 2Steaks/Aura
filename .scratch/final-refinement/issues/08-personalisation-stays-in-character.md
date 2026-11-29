# 08: Personalisation stays in character

**What to build:** Personalisation nudges the sound gradually and always within each mode's designed character. A user can see, in plain language, how their preferences are shaping what they hear.

**Blocked by:** 03, 04

**Status:** done

- [x] Profile influence is applied as slow parameter targets within each mode's designed ranges, never as instant jumps
- [x] An audit test applies extreme preference profiles and confirms every mode stays inside its loudness target and frequency envelope with no discontinuity
- [x] The preferences screen shows the top weighted preferences and their effect in plain language, with no scientific claims
- [x] Rating a session is quick and optional at the end of a session
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Built on the QA audit's transition matrix and the personalisation suites; added the sleep fade's steady decline, the fades table, and the extreme-profile check against each Mode's envelope and loudness reach.

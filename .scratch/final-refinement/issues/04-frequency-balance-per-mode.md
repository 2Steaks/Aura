# 04: Frequency balance per mode

**What to build:** Each mode gets a designed frequency profile that is comfortable over long sessions on headphones, laptops and phones. Harsh upper-mid content is capped in every mode, and sub-bass is felt but never boomy relative to the low-mids. Refine the layers and filtering in each mode to fit, then lock it in with audit tests.

**Blocked by:** 01, 02

**Status:** done, except the listening-led rebalance (ready-for-human)

- [x] Each mode's spectral envelope (band-energy ranges) lives in the sound-design module as design data, with Sleep the darkest
- [x] An audit test confirms each mode's band ratios fall inside its envelope at several seeds and at minimum and maximum intensity
- [x] An audit test confirms the presence-band ceiling holds in every mode
- [x] An audit test confirms the sub-to-low-mid ceiling holds in every mode
- [ ] Harsh or boomy items from the baseline listening log are resolved, with a before/after note per mode
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: Envelopes and tests in place; the baseline shows nothing harsh or boomy. The low-band crowding (audio-engine ticket 12) is deliberately not changed blind: it alters every Mode's character and needs ears. The ceilings stop it getting worse.

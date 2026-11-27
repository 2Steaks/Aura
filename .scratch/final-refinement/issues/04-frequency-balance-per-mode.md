# 04: Frequency balance per mode

**What to build:** Each mode gets a designed frequency profile that is comfortable over long sessions on headphones, laptops and phones. Harsh upper-mid content is capped in every mode, and sub-bass is felt but never boomy relative to the low-mids. Refine the layers and filtering in each mode to fit, then lock it in with audit tests.

**Blocked by:** 01, 02

**Status:** ready-for-agent

- [ ] Each mode's spectral envelope (band-energy ranges) lives in the sound-design module as design data, with Sleep the darkest
- [ ] An audit test confirms each mode's band ratios fall inside its envelope at several seeds and at minimum and maximum intensity
- [ ] An audit test confirms the presence-band ceiling holds in every mode
- [ ] An audit test confirms the sub-to-low-mid ceiling holds in every mode
- [ ] Harsh or boomy items from the baseline listening log are resolved, with a before/after note per mode
- [ ] Typecheck, lint, tests and build pass

# 10: Battery saver quality tier

**What to build:** A listener on an older or low-power device can turn on battery saver. The engine then does less processing while still sounding smooth and recognisably AURA, and switching tiers is inaudible apart from the reduced detail.

**Blocked by:** 07

**Status:** done (listening check pending)

- [x] Engine facade gains a quality tier setter (normal, battery saver), applied through the smoothed, click-free parameter path
- [x] What each tier reduces (voice count, reverb density, worklet oversampling, modulation rate) chosen within the architecture's performance budget and documented
- [x] Battery-saver setting goes through the Audio Lifecycle controller and is stored as a preference
- [x] Tests (engine facade seam): switching tiers mid-render produces no discontinuity and stays under the peak ceiling; battery-saver render remains non-silent within expected RMS bounds
- [ ] Listening check of both tiers via rendered WAV
- [x] Typecheck, lint, tests and build pass

## Comments

- 2026-11-29: The engine's tiers (`full`, `reduced`) and their click-free switching were built in audio-engine ticket 10 (what each reduces is in the parameter reference §4). This ticket adds the Battery saver setting, applied through the controller and kept with the preferences, and the full-tier render beside the reduced one for the listening check, which needs a person.

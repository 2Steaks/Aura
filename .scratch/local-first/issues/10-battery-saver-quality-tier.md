# 10: Battery saver quality tier

**What to build:** A listener on an older or low-power device can turn on battery saver. The engine then does less processing while still sounding smooth and recognisably AURA, and switching tiers is inaudible apart from the reduced detail.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Engine facade gains a quality tier setter (normal, battery saver), applied through the smoothed, click-free parameter path
- [ ] What each tier reduces (voice count, reverb density, worklet oversampling, modulation rate) chosen within the architecture's performance budget and documented
- [ ] Battery-saver setting goes through the Audio Lifecycle controller and is stored as a preference
- [ ] Tests (engine facade seam): switching tiers mid-render produces no discontinuity and stays under the peak ceiling; battery-saver render remains non-silent within expected RMS bounds
- [ ] Listening check of both tiers via rendered WAV
- [ ] Typecheck, lint, tests and build pass

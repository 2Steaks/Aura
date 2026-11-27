# 07: Persistence and personalisation end to end

**What to build:** Seam B proof that AURA remembers and learns. In the built app: changed preferences survive a reload. Completed sessions appear in the session history with the correct mode and duration. A consistent pattern of feedback (for example, repeatedly rating low-movement soundscapes highly) visibly shifts the profile shown on the preferences screen and the effective parameters the engine generates in the expected direction. Export → reset → import restores an equivalent profile, history and preferences. Reset really clears everything it says it clears.

Spec: `.scratch/qa-audit/spec.md` (stories 15–22).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** ready-for-agent

- [ ] Preferences persist across reload in all three engines
- [ ] Session history entries match the sessions run (mode, duration within tolerance)
- [ ] Feedback pattern moves the visible profile and the snapshot's effective parameters in the expected direction
- [ ] Pausing or disabling learning (explicit learning controls) stops profile changes
- [ ] Export → reset → import round trip restores equivalent data
- [ ] After reset, no personal data remains in IndexedDB or localStorage
- [ ] Defects fixed with regression tests
- [ ] Verify command passes

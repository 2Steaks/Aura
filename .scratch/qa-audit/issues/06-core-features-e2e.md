# 06: Core features end to end

**What to build:** Seam B proof that the main controls really drive the sound. In the built app: each of the four modes can be selected and the engine reports that mode running. Each user-facing slider (intensity, texture, movement, master volume and the advanced sound design controls) changes the matching effective parameter in the expected direction. The session timer matches elapsed listening time, including across pause and resume. The sleep timer starts its fade at the right time and stops playback at the configured time. Long durations use Playwright clock control, cross-checked by one short real-time test.

Spec: `.scratch/qa-audit/spec.md` (stories 1–2, 6–13; Time control in Seam B).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** ready-for-agent

- [ ] All four modes selectable, each confirmed via the snapshot, in all three engines
- [ ] Every slider moves its effective parameter in the expected direction; master volume confirmed on output level
- [ ] Session timer within 1 s of controlled elapsed time over a simulated 2-hour session, including across pause/resume
- [ ] One short real-time test confirms the timer isn't drifting in a way the controlled clock would hide
- [ ] Sleep timer fade starts and ends at the configured times and leaves the app stopped, with UI in agreement
- [ ] Results recorded in the feature verification matrix draft
- [ ] Defects fixed with regression tests
- [ ] Verify command passes

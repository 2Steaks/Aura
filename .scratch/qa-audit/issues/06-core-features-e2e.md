# 06: Core features end to end

**What to build:** Seam B proof that the main controls really drive the sound. In the built app: each of the four modes can be selected and the engine reports that mode running. Each user-facing slider (intensity, texture, movement, master volume and the advanced sound design controls) changes the matching effective parameter in the expected direction. The session timer matches elapsed listening time, including across pause and resume. The sleep timer starts its fade at the right time and stops playback at the configured time. Long durations use Playwright clock control, cross-checked by one short real-time test.

Spec: `.scratch/qa-audit/spec.md` (stories 1–2, 6–13; Time control in Seam B).

**Blocked by:** 02 (Playwright tracer against the production build)

**Status:** done

- [x] All four modes selectable, each confirmed via the snapshot, in all three engines
- [x] Every slider moves its effective parameter in the expected direction; master volume confirmed on output level
- [x] Session timer within 1 s of controlled elapsed time over a simulated 2-hour session, including across pause/resume
- [x] One short real-time test confirms the timer isn't drifting in a way the controlled clock would hide
- [x] Sleep timer fade starts and ends at the configured times and leaves the app stopped, with UI in agreement
- [x] Results recorded in the feature verification matrix draft
- [x] Defects fixed with regression tests
- [x] Verify command passes

## Comments

- 2026-11-29: The two-hour timer and the sleep fade's full length are proven with controlled clocks at the component and engine seams (listed in the status row); the e2e checks real time over a short stretch, as the ticket's fourth item asks. Found and fixed: Firefox rejected `Number.MAX_VALUE` as a source stop time (pause mid-transition, then play failed). Regression tests at both seams.

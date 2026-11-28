# 09: Soundscape cross-fade and long-run quality

**What to build:** Switching soundscape configurations cross-fades smoothly over several seconds (old voices release while new ones start), so changing modes later never feels abrupt. The full mix is proven over long sessions: stable loudness, continuous but unobtrusive evolution, and no audible loop. The checks library gains a non-repetition assertion.

**Blocked by:** 08

**Status:** resolved (implemented, numeric inspection done; listening pass PENDING)

- [x] Loading a new soundscape while playing cross-fades over a multi-second transition with bounded peak level during overlap
- [x] Shared checks library gains windowed descriptors and a similarity comparison (non-repetition) assertion, proven against a synthetic looped signal
- [x] Test: switching soundscapes produces no discontinuity and keeps peak bounded
- [x] Test: rapid repeated soundscape switching stays under the ceiling with no NaN
- [x] Test: multi-minute render of the default soundscape passes peak, click, NaN, denormal and unintended-silence checks
- [x] Test: windowed RMS stays within a narrow band over the long render
- [x] Test: windowed descriptors change above a minimum across the render, with every window-to-window change below a maximum
- [x] Test: no pair of distant windows matches above the similarity threshold

## Comments

**2026-11-28, implemented.**

- **How a transition works.** A Mode change while playing becomes a transition:
  - the root is kept where possible;
  - the pads voice-lead through a director transition chord, in one voice pool;
  - the other Layers cross-fade from one Bloom to the next on equal-power curves;
  - levels, Parameters, macro reach and the master spectrum glide.
- **Room.** Not cross-faded (one convolver); it changes at the next start.
- **Snapshot.** Gains `transition`.
- **Checks library.** The non-repetition and windowed-descriptor checks already exist from sound-design ticket 02 (`assertNoRepetition`, `variationOverTime`, `assertVariationWithin`), proven there against looped, near-looped and static signals. This ticket uses them, so that box is ticked on their evidence.
- **Findings.**
  - The tonal Layers' shared pitches make the mix's 1 s level move by up to about 2.6 dB with no transition at all, so the step test compares against an unswitched render.
  - Soundscapes need per-Layer gain matching: an unmatched noise colour surged 9 dB through the fade.
  - A transition peaks at 37 oscillators (the budget allows 32 at steady state). This is accepted for the transition's length and capped at 42 in the performance test.
- Numbers are in the development status.
- **Listening PENDING:** renders `transition-neutral-to-contrast-seed-1`, `transition-rapid-seed-1`, `long-run-seed-1-600s`.

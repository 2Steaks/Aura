# 09: Soundscape cross-fade and long-run quality

**What to build:** Switching soundscape configurations cross-fades smoothly over several seconds (old voices release while new ones start), so changing modes later never feels abrupt. The full mix is proven over long sessions: stable loudness, continuous but unobtrusive evolution, and no audible loop. The checks library gains a non-repetition assertion.

**Blocked by:** 08

**Status:** ready-for-agent

- [ ] Loading a new soundscape while playing cross-fades over a multi-second transition with bounded peak level during overlap
- [ ] Shared checks library gains windowed descriptors and a similarity comparison (non-repetition) assertion, proven against a synthetic looped signal
- [ ] Test: switching soundscapes produces no discontinuity and keeps peak bounded
- [ ] Test: rapid repeated soundscape switching stays under the ceiling with no NaN
- [ ] Test: multi-minute render of the default soundscape passes peak, click, NaN, denormal and unintended-silence checks
- [ ] Test: windowed RMS stays within a narrow band over the long render
- [ ] Test: windowed descriptors change above a minimum across the render, with every window-to-window change below a maximum
- [ ] Test: no pair of distant windows matches above the similarity threshold

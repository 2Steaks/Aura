# 04: Output safety and lifecycle: headroom, limiter, fades, dispose

**What to build:** AURA can never clip or start and stop abruptly. The master output stage has deliberate headroom and a safety limiter as the last line of defence. Start fades in, stop fades out to silence, and dispose releases the engine cleanly.

**Blocked by:** 03

**Status:** ready-for-agent

- [ ] Master bus: master gain with headroom → safety limiter → destination
- [ ] Start fades in over a documented attack time; stop fades out to silence over a documented release time
- [ ] Test: start renders with no discontinuity and a smooth level rise
- [ ] Test: stop reaches silence within the release time with no discontinuity
- [ ] Test: with all inputs driven to maximum, output peak never exceeds the ceiling
- [ ] Test: dispose stops all sound and leaves the engine unusable/inert without errors; calling it twice is safe
- [ ] Gain staging documented so the limiter is normally inactive

# 08: Macros, gain staging and spectral guardrails

**What to build:** The listener can shape the whole soundscape with six high-level macros (intensity, brightness, movement, density, space, texture balance) that glide over a few seconds and map to many layer and modulation parameters internally. The full mix is gain-staged so the master limiter stays mostly inactive. Master spectral guardrails (high-pass, gentle high-cut) and capped filter resonance mean no setting produces harsh, boomy or whistling output. The engine holds up under abuse.

**Blocked by:** 04, 05, 06, 07

**Status:** ready-for-agent

- [ ] Six macros exposed as facade parameters with documented ranges, mapped internally across layers, modulation and space stage
- [ ] Macro changes smoothed over a few seconds
- [ ] Documented nominal level per layer; summed nominal mix leaves headroom before the limiter
- [ ] Gentle master high-shelf/low-pass guardrail; Q capped per filter type (the 25 Hz sub-sonic high-pass already exists on the master bus, built in the foundation; revisit its cutoff only if the drone needs it)
- [ ] Demo view gains macro sliders
- [ ] Test: instant large macro changes produce no discontinuity
- [ ] Test: all layers and macros at maximum, output never exceeds the limiter ceiling and never produces NaN
- [ ] Test: rapid repeated parameter changes stay click-free and bounded
- [ ] Test: default soundscape at nominal settings keeps high-band and sub-band energy within guardrail limits and shows no resonance peak
- [ ] Glossary: Macro

# 03: First end-to-end path: Deep Focus flagship Soundscape

**What to build:** The first mode that actually sounds like itself. Setting Deep Focus through the facade plays a stable, deep, restrained, drone-led Soundscape. Its harmony is open fifths and fourths with no third or only a very soft one, from a narrow set of intervals; it has a single steady texture bed, gentle filtering, and no melodic phrases, pulses or sudden events. This proves the full path: Mode definition and Soundscape preset as data, through set mode, into the engine's layers, checked by offline renders. It doesn't evolve between scenes yet; ticket 04 adds that. Source: `.scratch/sound-design/spec.md`.

**Precondition:** handoff 2's full layer set (atmospheric foundation, harmonic pads, deep drone/sub-bass, organic noise, environmental texture) and its modulation system, reverb and delay are in place.

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] Mode definitions and Soundscape presets exist as typed declarative data; a preset references a Mode definition and narrows its ranges and weights
- [ ] Set mode accepts a mode and an optional Soundscape identifier and applies it, without breaking the existing facade behaviour from handoffs 1 and 2
- [ ] Pitched material uses just intonation relative to a root drawn from the mode's root range by the seeded random source
- [ ] The state snapshot reports the current Soundscape
- [ ] Test (long render, fixed seed): peak, click, NaN and silence checks pass
- [ ] Test: frequency profile is within Deep Focus bounds; no harsh highs above the shared cap; no excess sub-bass
- [ ] Test: no narrow resonances; mono-compatible; integrated loudness within tolerance of the common target
- [ ] WAV excerpt rendered; critical listening notes recorded in the development-status document
- [ ] The app shell plays Deep Focus live

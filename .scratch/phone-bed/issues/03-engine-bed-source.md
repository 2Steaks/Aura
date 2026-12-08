# 03: The engine bed source, tier gate and send bypass

**Status:** ready-for-agent

**Blocked by:** 02

- [ ] `ModePreset.noiseBed` and `SelectedPreset` passthrough; `SOFT_NOISE` carries it.
- [ ] `QualityLimits.preRenderedNoise` (false full, true reduced); `LayerContext.noiseBed()` and an engine `setNoiseBed`/option.
- [ ] A `BedNoiseSource` in `organic-noise.buildBloom` (chunked fetch/decode, loop crossfade, start offset/continuity; fallback to live); snapshot `noiseSource`.
- [ ] Force `organic-noise.reverb-send`/`delay-send` to 0 when the bed plays (`Layer`/`LayerDefinition` dry capability).
- [ ] `LayerBank.qualityChanged` called from `engine.setQualityTier` to crossfade live ↔ bed; live brightness/low filters on the bed.

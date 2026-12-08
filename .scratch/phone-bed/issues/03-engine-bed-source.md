# 03: The engine bed source, tier gate and send bypass

**Status:** resolved (2026-12-08)

**Blocked by:** 02

- [ ] `ModePreset.noiseBed` and `SelectedPreset` passthrough; `SOFT_NOISE` carries it.
- [ ] `QualityLimits.preRenderedNoise` (false full, true reduced); `LayerContext.noiseBed()` and an engine `setNoiseBed`/option.
- [ ] A `BedNoiseSource` in `organic-noise.buildBloom` (chunked fetch/decode, loop crossfade, start offset/continuity; fallback to live); snapshot `noiseSource`.
- [ ] Force `organic-noise.reverb-send`/`delay-send` to 0 when the bed plays (`Layer`/`LayerDefinition` dry capability).
- [ ] `LayerBank.qualityChanged` called from `engine.setQualityTier` to crossfade live ↔ bed; live brightness/low filters on the bed.

## Comments

**2026-12-08: the engine plays the bed on the reduced tier.** `ModePreset.noiseBed` (on `SOFT_NOISE`), `SelectedPreset` passthrough, `QualityLimits.preRenderedNoise`, `LayerContext.noiseBed`, a `Layer.dry()`/`qualityChanged()` capability, the bed branch in `organic-noise` (post-room brightness/low filter), the engine-owned sends forced to 0 while dry, a tier-change crossfade, and `EngineSnapshot.noiseSource`. `src/engine/beds/player.ts` fetches/decodes 30 s chunks ahead on the control clock and loops with a 0.5 s crossfade; `src/engine/noise-bed.test.ts` covers a synthetic two-chunk bed and the real 900 s bed (910 s render, no clicks or silence).

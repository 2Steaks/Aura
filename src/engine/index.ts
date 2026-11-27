/**
 * The audio engine's public surface (architecture §2): the only file other modules import.
 * A pure re-export; the facade is implemented in `engine.ts`.
 */
export { createEngine, type Engine, type EngineOptions, type EngineSnapshot } from './engine.ts';
export { OUTPUT_METER_FRAMES, type OutputLevel } from './master-bus.ts';
export { FADE_IN_SECONDS, FADE_OUT_SECONDS } from './fade-envelope.ts';
export type { LayerId, ParameterId } from './layers/registry.ts';
export { MODE_IDS, type ModeId } from './modes/mode.ts';
export { createRandomSource, type RandomSource } from './random/random-source.ts';
export type { Range } from './range.ts';

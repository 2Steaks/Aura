import { createLayerBank } from './layers/layer-bank.ts';
import type { LayerId, ParameterId } from './layers/registry.ts';
import { DEFAULT_MODE, isModeId, type ModeId } from './modes/mode.ts';
import { createRandomSource, randomSeed, type RandomSource } from './random/random-source.ts';

export type { LayerId, ParameterId } from './layers/registry.ts';
export { MODE_IDS, type ModeId } from './modes/mode.ts';
export { createRandomSource, type RandomSource } from './random/random-source.ts';

export interface EngineOptions {
  /** Live AudioContext in the app, OfflineAudioContext in tests. Always injected. */
  context: BaseAudioContext;
  /** Seeded Random source. Defaults to one seeded once from crypto.getRandomValues. */
  random?: RandomSource;
}

/** Read-only, serialisable view of the engine's state. */
export interface EngineSnapshot {
  readonly playing: boolean;
  readonly mode: ModeId;
  /** Layer level per Layer, 0–1, as clamped (the target, not the mid-ramp value). */
  readonly layerLevels: Readonly<Record<LayerId, number>>;
  /** Value per Parameter, as clamped to its safe range (the target, not mid-ramp). */
  readonly parameters: Readonly<Record<ParameterId, number>>;
}

export interface Engine {
  /** Begin playback with a fade-in. No-op if already playing. */
  start(): void;
  /** Fade out to silence, then release the sound sources. No-op if not playing. */
  stop(): void;
  /** Select a Mode. Unknown values (e.g. from a stale preset) are ignored. */
  setMode(mode: ModeId): void;
  /** Set a Layer's level, 0–1. Out-of-range values are clamped; the change is smoothed. */
  setLayerLevel(layer: LayerId, level: number): void;
  /** Set a Parameter. Clamped to its safe range; the change is smoothed. */
  setParameter(id: ParameterId, value: number): void;
  getState(): EngineSnapshot;
}

/** Deliberate headroom: the tracer tone peaks around -20 dBFS. */
const MASTER_LEVEL = 0.1;

export function createEngine({
  context,
  random = createRandomSource(randomSeed()),
}: EngineOptions): Engine {
  const master = new GainNode(context, { gain: MASTER_LEVEL });
  master.connect(context.destination);
  const layers = createLayerBank(context, random, master);
  let playing = false;
  let mode = DEFAULT_MODE;

  return {
    start() {
      if (playing) return;
      playing = true;
      layers.start();
    },
    stop() {
      if (!playing) return;
      playing = false;
      layers.stop();
    },
    setMode(next) {
      if (isModeId(next)) mode = next;
    },
    setLayerLevel(layer, level) {
      layers.setLevel(layer, level);
    },
    setParameter(id, value) {
      layers.setParameter(id, value);
    },
    getState() {
      return { playing, mode, layerLevels: layers.levels(), parameters: layers.parameters() };
    },
  };
}

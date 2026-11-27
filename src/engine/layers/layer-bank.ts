/**
 * Creates every registered Layer, owns their level gains and holds the clamped control
 * values the facade reports in its snapshot.
 */
import { afterAudioTime } from '../audio-clock.ts';
import { connectSummed } from '../mix.ts';
import { clampToRange, LAYER_LEVEL, levelToGain, smoothTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Layer, LayerDefinition } from './layer.ts';
import {
  isLayerId,
  LAYER_IDS,
  LAYERS,
  PARAMETERS,
  parseParameterId,
  recordOf,
  type LayerId,
  type ParameterId,
} from './registry.ts';

export interface LayerBank {
  start(): void;
  /** Fade every Layer to exact silence over `fadeSeconds`. */
  stop(fadeSeconds: number): void;
  /** Fade every Layer out over `fadeSeconds`, then release all Layer nodes. */
  dispose(fadeSeconds: number): void;
  setLevel(id: LayerId, level: number): void;
  setParameter(id: ParameterId, value: number): void;
  levels(): Record<LayerId, number>;
  parameters(): Record<ParameterId, number>;
}

interface LayerEntry {
  readonly layer: Layer;
  readonly levelGain: GainNode;
}

/**
 * The one guard for values arriving from outside the engine: an unknown id (a stale preset,
 * an untyped caller, so no `range`) or a NaN/±Infinity value is ignored, never thrown on
 * (architecture §4.1). Returns the value clamped into `range`, or null to ignore the call.
 */
function accept(range: Range | undefined, value: number): number | null {
  return range ? clampToRange(range, value) : null;
}

/** Look up a Layer id from outside the engine; null if no such Layer exists. */
function lookUpLayer(id: string): LayerId | null {
  return isLayerId(id) ? id : null;
}

export function createLayerBank(
  context: BaseAudioContext,
  random: RandomSource,
  destination: AudioNode,
): LayerBank {
  const entries = recordOf(
    LAYER_IDS.map((id): [LayerId, LayerEntry] => {
      const definition: LayerDefinition = LAYERS[id];
      const layer = definition.create({ context, random: random.fork(id) });
      const levelGain = new GainNode(context, { gain: levelToGain(LAYER_LEVEL.default) });
      layer.output.connect(levelGain);
      return [id, { layer, levelGain }];
    }),
  );
  /** The clamped targets the snapshot reports. */
  const levels = recordOf(LAYER_IDS.map((id) => [id, LAYER_LEVEL.default] as const));
  const values = recordOf(
    PARAMETERS.map(({ id, definition }) => [id, definition.default] as const),
  );
  const all = LAYER_IDS.map((id) => entries[id]);
  // Summed in a fixed order: three or more direct connections into the bus would make
  // same-Seed renders differ by float rounding (see mix.ts).
  const mixNodes = connectSummed(
    context,
    all.map(({ levelGain }) => levelGain),
    destination,
  );

  return {
    start() {
      for (const { layer } of all) layer.start();
    },
    stop(fadeSeconds) {
      for (const { layer } of all) layer.stop(fadeSeconds);
    },
    dispose(fadeSeconds) {
      for (const { layer } of all) {
        layer.stop(fadeSeconds);
        layer.dispose();
      }
      afterAudioTime(context, fadeSeconds, () => {
        for (const { levelGain } of all) levelGain.disconnect();
        for (const node of mixNodes) node.disconnect();
      });
    },
    setLevel(id, level) {
      const layer = lookUpLayer(id);
      const clamped = accept(layer ? LAYER_LEVEL : undefined, level);
      if (!layer || clamped === null) return;
      levels[layer] = clamped;
      const { gain } = entries[layer].levelGain;
      smoothTo(gain, levelToGain(clamped), context, LAYER_LEVEL.smoothingSeconds);
    },
    setParameter(id, value) {
      const target = parseParameterId(id);
      const clamped = accept(target?.definition, value);
      if (!target || clamped === null) return;
      values[target.id] = clamped;
      entries[target.layer].layer.setParameter(target.name, clamped);
    },
    parameters() {
      return { ...values };
    },
    levels() {
      return { ...levels };
    },
  };
}

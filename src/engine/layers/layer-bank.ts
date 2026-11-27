/**
 * Creates every registered Layer, owns their level gains and holds the clamped control
 * values the facade reports in its snapshot.
 */
import { connectSummed } from '../mix.ts';
import { clampToRange, LAYER_LEVEL, levelToGain, smoothTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { LayerDefinition } from './layer.ts';
import { LAYER_IDS, LAYERS, type LayerId, type ParameterId } from './registry.ts';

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

export function createLayerBank(
  context: BaseAudioContext,
  random: RandomSource,
  destination: AudioNode,
): LayerBank {
  const entries = LAYER_IDS.map((id) => {
    const definition: LayerDefinition = LAYERS[id];
    const layer = definition.create({ context, random: random.fork(id) });
    const levelGain = new GainNode(context, { gain: levelToGain(LAYER_LEVEL.default) });
    layer.output.connect(levelGain);
    const values = new Map(
      Object.entries(definition.parameters).map(([name, parameter]) => [name, parameter.default]),
    );
    return { id, definition, layer, levelGain, level: LAYER_LEVEL.default, values };
  });
  // Summed in a fixed order: three or more direct connections into the bus would make
  // same-Seed renders differ by float rounding (see mix.ts).
  const mixNodes = connectSummed(
    context,
    entries.map(({ levelGain }) => levelGain),
    destination,
  );
  const entry = (id: LayerId) => entries.find((candidate) => candidate.id === id);

  return {
    start() {
      for (const { layer } of entries) layer.start();
    },
    stop(fadeSeconds) {
      for (const { layer } of entries) layer.stop(fadeSeconds);
    },
    dispose(fadeSeconds) {
      for (const { layer } of entries) {
        layer.stop(fadeSeconds);
        layer.dispose();
      }
      // A silent source used as a timer on the audio clock: release the level gains once
      // every Layer's fade has finished.
      const now = context.currentTime;
      const timer = new ConstantSourceNode(context, { offset: 0 });
      timer.onended = () => {
        for (const { levelGain } of entries) levelGain.disconnect();
        for (const node of mixNodes) node.disconnect();
      };
      timer.start(now);
      timer.stop(now + fadeSeconds);
    },
    setLevel(id, level) {
      const target = entry(id);
      const clamped = clampToRange(LAYER_LEVEL, level);
      if (!target || clamped === null) return; // unknown at runtime or NaN: ignore, never throw
      target.level = clamped;
      smoothTo(target.levelGain.gain, levelToGain(clamped), context, LAYER_LEVEL.smoothingSeconds);
    },
    setParameter(id, value) {
      const [layerId = '', name = ''] = id.split('.', 2);
      const target = entries.find((candidate) => candidate.id === layerId);
      const parameters = target?.definition.parameters ?? {};
      const parameter = Object.hasOwn(parameters, name) ? parameters[name] : undefined;
      const clamped = parameter ? clampToRange(parameter, value) : null;
      if (!target || clamped === null) return; // unknown at runtime or NaN: ignore, never throw
      target.values.set(name, clamped);
      target.layer.setParameter(name, clamped);
    },
    parameters() {
      return Object.fromEntries(
        entries.flatMap(({ id, values }) =>
          [...values].map(([name, value]) => [`${id}.${name}`, value]),
        ),
      ) as Record<ParameterId, number>;
    },
    levels() {
      return Object.fromEntries(entries.map(({ id, level }) => [id, level])) as Record<
        LayerId,
        number
      >;
    },
  };
}

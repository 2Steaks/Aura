/**
 * Facade-level helpers for engine tests (test-support code). Tests hear one Layer on its own
 * by setting every other Layer's level to zero through the facade, never by reaching inside.
 */
import { LAYER_IDS, type Engine, type LayerId, type SoundscapeInput } from '../engine/index.ts';

/** Silence every Layer except `layer`. */
export function solo(engine: Engine, layer: LayerId): Engine {
  for (const id of LAYER_IDS) if (id !== layer) engine.setLayerLevel(id, 0);
  return engine;
}

/** Turn a Layer's sends to the space stage off, so a test hears the Layer, not the room. */
export function dry(engine: Engine, layer: LayerId): Engine {
  engine.setParameter(`${layer}.reverb-send`, 0);
  engine.setParameter(`${layer}.delay-send`, 0);
  return engine;
}

/**
 * A Soundscape input with every Layer's sends at 0 from the first sample, merged into `input`:
 * the dry sound alone, with the room out of the signal path.
 */
export function roomless(input: SoundscapeInput = {}): SoundscapeInput {
  const sends = Object.fromEntries(
    LAYER_IDS.flatMap((id) => [
      [`${id}.reverb-send`, 0],
      [`${id}.delay-send`, 0],
    ]),
  );
  return {
    ...input,
    layers: { ...input.layers, parameters: { ...input.layers?.parameters, ...sends } },
  };
}

/** Largest absolute sample difference between two renders, over every channel. */
export function maxSampleDifference(a: AudioBuffer, b: AudioBuffer): number {
  let max = a.length === b.length ? 0 : Infinity;
  for (let channel = 0; channel < a.numberOfChannels; channel++) {
    const x = a.getChannelData(channel);
    const y = b.getChannelData(channel);
    for (let i = 0; i < x.length; i++) max = Math.max(max, Math.abs((x[i] ?? 0) - (y[i] ?? 0)));
  }
  return max;
}

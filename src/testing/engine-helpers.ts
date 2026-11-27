/**
 * Facade-level helpers for engine tests (test-support code). Tests hear one Layer on its own
 * by setting every other Layer's level to zero through the facade, never by reaching inside.
 */
import { LAYER_IDS, type Engine, type LayerId } from '../engine/index.ts';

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

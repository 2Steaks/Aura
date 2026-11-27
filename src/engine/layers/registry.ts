/**
 * The Layer registry: the one place that lists which Layers exist. Handoff 2 adds a Layer
 * by adding one entry here; `LayerId` and `ParameterId` follow, and the facade doesn't
 * change.
 */
import type { LayerDefinition } from './layer.ts';
import { harmonicPadLayer } from './harmonic-pad.ts';

export const LAYERS = {
  'harmonic-pad': harmonicPadLayer,
} satisfies Record<string, LayerDefinition>;

export type LayerId = keyof typeof LAYERS;

type ParameterNameOf<D> = D extends LayerDefinition<infer P> ? P : never;

/** Engine-wide Parameter id: `<layer>.<parameter>`, e.g. `harmonic-pad.brightness`. */
export type ParameterId = {
  [Id in LayerId]: `${Id}.${ParameterNameOf<(typeof LAYERS)[Id]>}`;
}[LayerId];

export const LAYER_IDS = Object.keys(LAYERS) as LayerId[];

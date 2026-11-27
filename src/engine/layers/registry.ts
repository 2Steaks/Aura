/**
 * The Layer registry: the one place that lists which Layers exist. Handoff 2 adds a Layer
 * by adding one entry here; `LayerId` and `ParameterId` follow, and the facade doesn't
 * change.
 */
import type { ParameterDefinition } from '../params/parameter.ts';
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

/** Runtime check for Layer ids arriving from outside (stored presets, untyped callers). */
export function isLayerId(value: string): value is LayerId {
  return Object.hasOwn(LAYERS, value);
}

export const LAYER_IDS: readonly LayerId[] = Object.keys(LAYERS).filter(isLayerId);

/** What a Parameter id refers to: its Layer, its name within the Layer and its definition. */
export interface ParameterTarget {
  readonly id: ParameterId;
  readonly layer: LayerId;
  readonly name: string;
  readonly definition: ParameterDefinition;
}

/**
 * Every Parameter, keyed by its id string. Built once from the registry; this is the only
 * place a Parameter id is composed or taken apart.
 */
const PARAMETER_TARGETS: ReadonlyMap<string, ParameterTarget> = new Map(
  LAYER_IDS.flatMap((layer) => {
    const parameters: LayerDefinition['parameters'] = LAYERS[layer].parameters;
    return Object.entries(parameters).map(([name, definition]): [string, ParameterTarget] => {
      // Sound by construction: `layer` is a registered Layer and `name` one of its parameters.
      const id = `${layer}.${name}` as ParameterId;
      return [id, { id, layer, name, definition }];
    });
  }),
);

/** Every registered Parameter, in registry order. */
export const PARAMETERS: readonly ParameterTarget[] = [...PARAMETER_TARGETS.values()];

/** Resolve a Parameter id from outside the engine; null if no such Parameter exists. */
export function parseParameterId(id: string): ParameterTarget | null {
  return PARAMETER_TARGETS.get(id) ?? null;
}

/**
 * A record with one value per key, typed by the key union. Callers pass every key of `K`
 * (a full id list from this registry), which is what makes the result a complete record.
 */
export function recordOf<K extends string, V>(entries: readonly (readonly [K, V])[]): Record<K, V> {
  return Object.fromEntries(entries) as Record<K, V>;
}

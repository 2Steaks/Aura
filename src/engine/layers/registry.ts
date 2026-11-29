/**
 * The Layer registry: the one place that lists which Layers exist. Handoff 2 adds a Layer
 * by adding one entry here; `LayerId` and `ParameterId` follow, and the facade doesn't
 * change.
 */
import { LAYER_LEVEL, type ParameterDefinition } from '../params/parameter.ts';
import type { LayerDefinition } from './layer.ts';
import { atmosphericFoundationLayer } from './atmospheric-foundation.ts';
import { deepDroneLayer } from './deep-drone.ts';
import { environmentalTextureLayer } from './environmental-texture.ts';
import { harmonicPadLayer } from './harmonic-pad.ts';
import { organicNoiseLayer } from './organic-noise.ts';
import { pulseLayer } from './pulse.ts';

export const LAYERS = {
  'atmospheric-foundation': atmosphericFoundationLayer,
  'deep-drone': deepDroneLayer,
  'harmonic-pad': harmonicPadLayer,
  'organic-noise': organicNoiseLayer,
  'environmental-texture': environmentalTextureLayer,
  pulse: pulseLayer,
} satisfies Record<string, LayerDefinition>;

export type LayerId = keyof typeof LAYERS;

type ParameterNameOf<D> = D extends LayerDefinition<infer P> ? P : never;

/**
 * Parameters every Layer has, owned by the engine rather than the Layer: how much of the
 * Layer (after its level) goes to the space stage's reverb and delay. A 0–1 control through
 * the same cubic taper as Layer level.
 */
export const SEND_PARAMETERS = {
  'reverb-send': { unit: 'level', min: 0, max: 1, default: 0.85, smoothingSeconds: 0.5 },
  'delay-send': { unit: 'level', min: 0, max: 1, default: 0.45, smoothingSeconds: 0.5 },
} as const satisfies Record<string, ParameterDefinition>;

export type SendParameter = keyof typeof SEND_PARAMETERS;

/** Engine-wide Parameter id: `<layer>.<parameter>`, e.g. `harmonic-pad.brightness`. */
export type ParameterId = {
  [Id in LayerId]: `${Id}.${ParameterNameOf<(typeof LAYERS)[Id]> | SendParameter}`;
}[LayerId];

/** Runtime check for Layer ids arriving from outside (stored presets, untyped callers). */
export function isLayerId(value: string): value is LayerId {
  return Object.hasOwn(LAYERS, value);
}

export const LAYER_IDS: readonly LayerId[] = Object.keys(LAYERS).filter(isLayerId);

/** A Layer's level when a Soundscape doesn't set one. */
export function defaultLevel(layer: LayerId): number {
  return (LAYERS[layer] as LayerDefinition).defaultLevel ?? LAYER_LEVEL.default;
}

/** What a Parameter id refers to: its Layer, its name within the Layer and its definition. */
export interface ParameterTarget {
  readonly id: ParameterId;
  readonly layer: LayerId;
  readonly name: string;
  readonly definition: ParameterDefinition;
  /** Set for the engine-owned sends; absent for the Layer's own Parameters. */
  readonly send?: SendParameter;
}

/**
 * Every Parameter, keyed by its id string. Built once from the registry; this is the only
 * place a Parameter id is composed or taken apart.
 */
const PARAMETER_TARGETS: ReadonlyMap<string, ParameterTarget> = new Map(
  LAYER_IDS.flatMap((layer) => {
    const parameters: LayerDefinition['parameters'] = LAYERS[layer].parameters;
    const own = Object.entries(parameters).map(([name, definition]): [string, ParameterTarget] => {
      // Sound by construction: `layer` is a registered Layer and `name` one of its parameters.
      const id = `${layer}.${name}` as ParameterId;
      return [id, { id, layer, name, definition }];
    });
    const { defaultSends } = LAYERS[layer] as LayerDefinition;
    const sends = (Object.keys(SEND_PARAMETERS) as SendParameter[]).map(
      (send): [string, ParameterTarget] => {
        const id = `${layer}.${send}` as ParameterId;
        const shared = SEND_PARAMETERS[send];
        const definition = { ...shared, default: defaultSends?.[send] ?? shared.default };
        return [id, { id, layer, name: send, definition, send }];
      },
    );
    return [...own, ...sends];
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

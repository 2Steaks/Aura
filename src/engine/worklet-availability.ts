/**
 * Which AudioWorklet modules this context has (ADR 0008): the three are loaded independently,
 * so one failing module no longer sends all of its consumers to the buffer fallback. The loader
 * records what it loaded; a context that never went through the loader is probed once, so an
 * engine built directly in a test still makes the right per-module choice.
 */
import { natureWorkletAvailable } from './nature/generated-source.ts';
import { noiseWorkletAvailable } from './noise/noise-source.ts';
import { reverbWorkletAvailable } from './space/space-stage.ts';

export type WorkletModule = 'noise' | 'nature' | 'reverb';

export interface WorkletAvailability {
  readonly noise: boolean;
  readonly nature: boolean;
  readonly reverb: boolean;
  /** Every module loaded: the engine's snapshot calls that active. */
  readonly all: boolean;
}

function availabilityOf(modules: Record<WorkletModule, boolean>): WorkletAvailability {
  return {
    ...modules,
    all: modules.noise && modules.nature && modules.reverb,
  };
}

const recorded = new WeakMap<BaseAudioContext, WorkletAvailability>();

/** Record what the loader found, so sources don't each probe the context. */
export function recordWorklets(context: BaseAudioContext, availability: WorkletAvailability): void {
  recorded.set(context, availability);
}

/** The modules available on `context`: as loaded, or probed once when it never went through the loader. */
export function workletsOn(context: BaseAudioContext): WorkletAvailability {
  const known = recorded.get(context);
  if (known) return known;
  const availability = availabilityOf({
    noise: noiseWorkletAvailable(context),
    nature: natureWorkletAvailable(context),
    reverb: reverbWorkletAvailable(context),
  });
  recorded.set(context, availability);
  return availability;
}

export function workletAvailable(context: BaseAudioContext, module: WorkletModule): boolean {
  return workletsOn(context)[module];
}

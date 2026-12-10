/**
 * Loading the engine's AudioWorklet modules (ADR 0008). Separate from `createEngine` because
 * `addModule` is asynchronous and `start` must stay synchronous for iOS gesture rules: the
 * composition root resumes the context in the tap, awaits this (a few milliseconds), then
 * creates and starts the engine.
 *
 * The three modules load independently: one that fails is reported as unavailable, and the
 * sources that would have used it fall back to buffers on their own, without taking the other
 * two down with it. The result is recorded for `workletAvailable` in `worklet-availability.ts`.
 */
import natureProcessorUrl from '../nature/nature-processor.ts?worker&url';
import reverbProcessorUrl from '../space/reverb-processor.ts?worker&url';
import {
  recordWorklets,
  type WorkletAvailability,
  type WorkletModule,
} from '../worklet-availability.ts';
import noiseProcessorUrl from './noise-processor.ts?worker&url';

const MODULES: readonly { readonly module: WorkletModule; readonly url: string }[] = [
  { module: 'noise', url: noiseProcessorUrl },
  { module: 'reverb', url: reverbProcessorUrl },
  { module: 'nature', url: natureProcessorUrl },
];

/** Load every engine worklet into `context`, each independently. */
export async function loadEngineWorklets(context: BaseAudioContext): Promise<WorkletAvailability> {
  const loaded: Record<WorkletModule, boolean> = { noise: false, nature: false, reverb: false };
  await Promise.all(
    MODULES.map(async ({ module, url }) => {
      try {
        await context.audioWorklet.addModule(url);
        loaded[module] = true;
      } catch {
        loaded[module] = false;
      }
    }),
  );
  const availability: WorkletAvailability = {
    ...loaded,
    all: loaded.noise && loaded.nature && loaded.reverb,
  };
  recordWorklets(context, availability);
  return availability;
}

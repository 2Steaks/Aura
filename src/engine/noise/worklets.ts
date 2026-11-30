/**
 * Loading the engine's AudioWorklet modules (ADR 0008). Separate from `createEngine` because
 * `addModule` is asynchronous and `start` must stay synchronous for iOS gesture rules: the
 * composition root resumes the context in the tap, awaits this (a few milliseconds), then
 * creates and starts the engine. Layers detect a loaded module when they build a Bloom and
 * fall back to buffer-based sources if it isn't there.
 */
import natureProcessorUrl from '../nature/nature-processor.ts?worker&url';
import reverbProcessorUrl from '../space/reverb-processor.ts?worker&url';
import noiseProcessorUrl from './noise-processor.ts?worker&url';

/** Load every engine worklet into `context`. Resolves true if they loaded, false if not. */
export async function loadEngineWorklets(context: BaseAudioContext): Promise<boolean> {
  try {
    await Promise.all(
      [noiseProcessorUrl, reverbProcessorUrl, natureProcessorUrl].map((url) =>
        context.audioWorklet.addModule(url),
      ),
    );
    return true;
  } catch {
    return false;
  }
}

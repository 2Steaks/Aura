/**
 * Loading the rendered Coloured noise bed (ADR 0031): the engine never fetches, so the app
 * fetches the bed's first chunk (already encoded at 30 s) and decodes it, then hands the
 * engine a bank whose fetch supplies the rest as it plays. One load per context and Preset;
 * a failure is logged and live noise plays instead.
 */
import { noiseBedFor, type NoiseBedBank } from '../engine/index.ts';

export type BedFetchBytes = (url: string) => Promise<ArrayBuffer>;

const loads = new WeakMap<BaseAudioContext, Map<string, Promise<NoiseBedBank | null>>>();

export function loadNoiseBed(
  context: BaseAudioContext,
  presetId: string | undefined,
  fetchBytes: BedFetchBytes,
): Promise<NoiseBedBank | null> {
  if (!presetId) return Promise.resolve(null);
  const bed = noiseBedFor(presetId);
  if (!bed) return Promise.resolve(null);
  let perContext = loads.get(context);
  if (!perContext) {
    perContext = new Map();
    loads.set(context, perContext);
  }
  const known = perContext.get(presetId);
  if (known) return known;
  const first = bed.chunks[0];
  const load = (
    first
      ? fetchBytes(first.url).then((bytes) => context.decodeAudioData(bytes))
      : Promise.reject(new Error('the bed has no chunks'))
  )
    .then((buffer): NoiseBedBank => ({ bed, first: buffer, fetch: fetchBytes }))
    .catch((error: unknown) => {
      console.warn(`AURA: the ${presetId} bed didn't load; live noise plays.`, error);
      return null;
    });
  perContext.set(presetId, load);
  return load;
}

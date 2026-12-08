/**
 * Loading the Pulse's recorded hits (ADR 0022): the engine never fetches (architecture §2), so the
 * composition root fetches the files soundscape-skills' `tools/aura/beat-samples/` made, decodes them on the live context
 * and hands the bank to each engine it creates. One load per context, in the background once the sound
 * has started (`liveEngine.ts`); until it lands, or if it fails, the Pulse synthesises its hits.
 */
import {
  BEAT_SAMPLE_SETS,
  createBeatBank,
  type BeatSampleBank,
  type BeatSampleSet,
} from '../engine/index.ts';

const loads = new WeakMap<BaseAudioContext, Promise<BeatSampleBank | null>>();

/** Fetch and decode every hit the manifest lists; null if none could be loaded. */
export function loadBeatSamples(
  context: BaseAudioContext,
  sets: Readonly<Record<string, BeatSampleSet>> = BEAT_SAMPLE_SETS,
  base: string = import.meta.env.BASE_URL,
): Promise<BeatSampleBank | null> {
  const known = loads.get(context);
  if (known) return known;
  const files = [...new Set(Object.values(sets).flatMap((set) => set.samples.map((s) => s.file)))];
  const load = Promise.all(
    files.map(async (file): Promise<[string, AudioBuffer] | null> => {
      try {
        const response = await fetch(`${base}${file}`);
        if (!response.ok) return null;
        return [file, await context.decodeAudioData(await response.arrayBuffer())];
      } catch {
        return null;
      }
    }),
  ).then((decoded) => {
    const found = decoded.filter((each) => each !== null);
    if (found.length < files.length) {
      console.warn(
        `AURA: ${files.length - found.length} beat samples didn't load; those hits are synthesised.`,
      );
    }
    return found.length > 0 ? createBeatBank(new Map(found), sets) : null;
  });
  loads.set(context, load);
  return load;
}

/**
 * Loading the recorded stems (ADR 0025): as with the beat's hits, the engine never fetches
 * (architecture §2), so the composition root fetches the phrases `tools/stems/` made, decodes
 * them on the live context and hands the bank to each engine. One load per context, in the
 * background after the sound has started; until it lands, a stem Soundscape plays its bed alone.
 * A set loses any phrase that fails to load; a set with none left is left out.
 */
import { STEM_SETS, type StemBank, type StemSet } from '../engine/index.ts';

const loads = new WeakMap<BaseAudioContext, Promise<StemBank | null>>();

export function loadStems(
  context: BaseAudioContext,
  sets: Readonly<Record<string, StemSet>> = STEM_SETS,
  base: string = import.meta.env.BASE_URL,
): Promise<StemBank | null> {
  const known = loads.get(context);
  if (known) return known;
  const decode = async (file: string): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(`${base}${file}`);
      if (!response.ok) return null;
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch {
      return null;
    }
  };
  const load = Promise.all(
    Object.entries(sets).map(async ([id, set]) => {
      const phrases = (await Promise.all(set.phrases.map(decode))).filter((each) => each !== null);
      if (phrases.length < set.phrases.length) {
        console.warn(`AURA: ${set.phrases.length - phrases.length} phrases of ${id} didn't load.`);
      }
      return [id, phrases] as const;
    }),
  ).then((entries) => {
    const bank = new Map(entries.filter(([, phrases]) => phrases.length > 0));
    return bank.size > 0 ? bank : null;
  });
  loads.set(context, load);
  return load;
}

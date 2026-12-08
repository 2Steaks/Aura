/**
 * Loading the recorded sets (ADR 0025, ADR 0026): as with the beat's hits, the engine never
 * fetches (architecture §2), so the composition root fetches the files soundscape-skills' `tools/aura/recorded/` made,
 * decodes them on the live context and hands the bank to each engine. One load per context, in
 * the background after the sound has started; until it lands, a Soundscape's recorded lanes are
 * silent and its bed plays alone. A set loses any file that fails to load; a set with none left
 * is left out.
 */
import { RECORDED_SETS, type RecordedBank, type RecordedSet } from '../engine/index.ts';

const loads = new WeakMap<BaseAudioContext, Promise<RecordedBank | null>>();

export function loadRecorded(
  context: BaseAudioContext,
  sets: Readonly<Record<string, Pick<RecordedSet, 'files'>>> = RECORDED_SETS,
  base: string = import.meta.env.BASE_URL,
): Promise<RecordedBank | null> {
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
      const decoded = (await Promise.all(set.files.map(decode))).filter(
        (each): each is AudioBuffer => each !== null,
      );
      if (decoded.length < set.files.length) {
        console.warn(`AURA: ${set.files.length - decoded.length} files of ${id} didn't load.`);
      }
      return [id, decoded] as const;
    }),
  ).then((entries) => {
    const bank = new Map(entries.filter(([, files]) => files.length > 0));
    return bank.size > 0 ? bank : null;
  });
  loads.set(context, load);
  return load;
}

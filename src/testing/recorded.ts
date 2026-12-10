/**
 * The shipped recorded sets (ADR 0025, ADR 0026), decoded for test renders, so a Soundscape with
 * recorded lanes is measured with them, not as its bed alone. Fetched once from the dev server
 * (`public/`), decoded once per sample rate.
 */
import {
  RECORDED_SETS,
  type RecordedBank,
  type RecordingFetch,
} from '../engine/asset-manifests.ts';
import type { ModePreset } from '../engine/index.ts';

const files = new Map<string, Promise<ArrayBuffer>>();
const banks = new Map<number, Promise<RecordedBank>>();

function fetched(file: string): Promise<ArrayBuffer> {
  let pending = files.get(file);
  if (!pending) {
    pending = fetch(`/${file}`).then((response) => {
      if (!response.ok) throw new Error(`recorded ${file}: ${response.status}`);
      return response.arrayBuffer();
    });
    files.set(file, pending);
  }
  return pending;
}

/** Every shipped set, decoded at the context's rate. */
export function testRecorded(context: BaseAudioContext): Promise<RecordedBank> {
  let pending = banks.get(context.sampleRate);
  if (!pending) {
    pending = Promise.all(
      Object.entries(RECORDED_SETS).map(async ([id, set]) => {
        const buffers = await Promise.all(
          // decodeAudioData detaches its input, so each decode takes a copy.
          set.files.map(async (file) => context.decodeAudioData((await fetched(file)).slice(0))),
        );
        return [id, buffers] as const;
      }),
    ).then((entries) => new Map(entries));
    banks.set(context.sampleRate, pending);
  }
  return pending;
}

/**
 * A piece's chunks (ADR 0027), fetched from the dev server's `public/pieces/` (the import writes
 * them there; they are never committed, so a fresh clone imports first).
 */
export const testPieceFetch: RecordingFetch = async (url) => (await fetched(url)).slice(0);

/**
 * Hand a Soundscape's engine its recordings; nothing for one without recorded lanes, a piece or a
 * Nature scene (whose recorded sources fetch their pieces' chunks, ADR 0029).
 */
export async function withRecorded(
  engine: {
    setRecordedBank(bank: RecordedBank): void;
    setRecordingFetch?(fetch: RecordingFetch): void;
  },
  context: BaseAudioContext,
  preset: Pick<ModePreset, 'recorded' | 'piece' | 'nature'>,
): Promise<void> {
  if (preset.recorded?.length) engine.setRecordedBank(await testRecorded(context));
  if ((preset.piece?.recordings || preset.nature) && engine.setRecordingFetch) {
    engine.setRecordingFetch(testPieceFetch);
  }
}

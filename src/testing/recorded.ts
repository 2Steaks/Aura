/**
 * The shipped recorded sets (ADR 0025, ADR 0026), decoded for test renders, so a Soundscape with
 * recorded lanes is measured with them, not as its bed alone. Fetched once from the dev server
 * (`public/`), decoded once per sample rate.
 */
import {
  RECORDED_SETS,
  type ModePreset,
  type PieceBank,
  type PieceFile,
  type RecordedBank,
} from '../engine/index.ts';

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
 * A piece's recordings (ADR 0027), fetched from the dev server's `public/pieces/` (the import
 * writes them there; they are never committed, so a fresh clone imports first).
 */
export async function testPieceBank(context: BaseAudioContext, files: readonly PieceFile[]) {
  const decoded = await Promise.all(
    files.map(
      async (file) =>
        [file.asset, context.decodeAudioData((await fetched(file.url)).slice(0))] as const,
    ),
  );
  return new Map(
    await Promise.all(decoded.map(async ([id, buffer]) => [id, await buffer] as const)),
  );
}

/** Hand a Soundscape's engine its recordings; nothing for one without recorded lanes or piece. */
export async function withRecorded(
  engine: { setRecordedBank(bank: RecordedBank): void; setPieceBank?(bank: PieceBank): void },
  context: BaseAudioContext,
  preset: Pick<ModePreset, 'recorded' | 'piece'>,
): Promise<void> {
  if (preset.recorded?.length) engine.setRecordedBank(await testRecorded(context));
  if (preset.piece?.files && engine.setPieceBank) {
    engine.setPieceBank(await testPieceBank(context, preset.piece.files));
  }
}

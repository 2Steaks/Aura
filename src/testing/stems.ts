/**
 * The shipped stem sets (ADR 0025), decoded for test renders, so a stem Soundscape is measured
 * with its phrases, not as its bed alone. Fetched once from the dev server (`public/`), decoded
 * once per sample rate.
 */
import { STEM_SETS, type ModePreset, type StemBank } from '../engine/index.ts';

const files = new Map<string, Promise<ArrayBuffer>>();
const banks = new Map<number, Promise<StemBank>>();

function fetched(file: string): Promise<ArrayBuffer> {
  let pending = files.get(file);
  if (!pending) {
    pending = fetch(`/${file}`).then((response) => {
      if (!response.ok) throw new Error(`stem ${file}: ${response.status}`);
      return response.arrayBuffer();
    });
    files.set(file, pending);
  }
  return pending;
}

/** Every shipped set, decoded at the context's rate. */
export function testStems(context: BaseAudioContext): Promise<StemBank> {
  let pending = banks.get(context.sampleRate);
  if (!pending) {
    pending = Promise.all(
      Object.entries(STEM_SETS).map(async ([id, set]) => {
        const buffers = await Promise.all(
          // decodeAudioData detaches its input, so each decode takes a copy.
          set.phrases.map(async (file) => context.decodeAudioData((await fetched(file)).slice(0))),
        );
        return [id, buffers] as const;
      }),
    ).then((entries) => new Map(entries));
    banks.set(context.sampleRate, pending);
  }
  return pending;
}

/** Hand a stem Soundscape's engine its phrases; nothing for any other. */
export async function withStems(
  engine: { setStemBank(bank: StemBank): void },
  context: BaseAudioContext,
  preset: Pick<ModePreset, 'stems'>,
): Promise<void> {
  if (preset.stems) engine.setStemBank(await testStems(context));
}

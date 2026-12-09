/**
 * The rendered Coloured noise beds (ADR 0031): one folder each in `src/engine/beds/<preset>/`,
 * written by `npm run encode-bed` from a render of the real engine at the reduced tier. The
 * audio itself is `public/beds/<preset>/`, gitignored and uploaded on deploy; `bed.json` holds
 * the chunk metadata (30 s cores with 0.5 s margins, encoder delay) and `files.json` the flat
 * list the build and the uploader read.
 *
 * A bed is a render cache of the existing design, not a new sound: it is regenerated when the
 * Soundscape design changes, and only the reduced (phone) tier plays it.
 */
import { chunkProblems, type RecordedChunk } from '../recorded/chunk.ts';
/** A bed's chunk is the same encoded-chunk layout a piece uses (`recorded/chunk.ts`). */
export type BedChunk = RecordedChunk;

/** `bed.json`, as `npm run encode-bed` writes it. */
export interface NoiseBed {
  readonly preset: string;
  readonly seed: number;
  /** The bed's length after the start fade-in was trimmed, seconds. */
  readonly seconds: number;
  readonly sample_rate: number;
  readonly encoder_delay_frames: number;
  readonly chunks: readonly BedChunk[];
}

/** `files.json`, the flat list for the build and the uploader. */
export interface BedFiles {
  readonly bed: string;
  readonly bytes: number;
  readonly files: readonly {
    readonly url: string;
    readonly bytes: number;
    readonly sha256: string;
  }[];
}

const DATA = import.meta.glob<unknown>('./*/bed.json', { eager: true, import: 'default' });

/** Every problem with one bed's metadata, in words for whoever ran `encode-bed`. */
export function bedProblems(folder: string, data: unknown): string[] {
  if (typeof data !== 'object' || data === null)
    return [`beds/${folder}/bed.json is not an object`];
  const bed = data as Record<string, unknown>;
  const problems: string[] = [];
  if (bed.preset !== folder) problems.push(`beds/${folder}: bed.json names ${String(bed.preset)}`);
  if (typeof bed.sample_rate !== 'number' || !(bed.sample_rate > 0)) {
    problems.push(`beds/${folder}: sample_rate is not positive`);
  }
  if (
    typeof bed.encoder_delay_frames !== 'number' ||
    !Number.isInteger(bed.encoder_delay_frames) ||
    bed.encoder_delay_frames < 0
  ) {
    problems.push(`beds/${folder}: encoder_delay_frames is not a frame count`);
  }
  if (!Array.isArray(bed.chunks) || bed.chunks.length === 0) {
    problems.push(`beds/${folder}: chunks is empty`);
  } else {
    bed.chunks.forEach((chunk, index) => {
      problems.push(...chunkProblems(chunk, `beds/${folder}/bed.json: chunks[${index}]`));
    });
  }
  return problems;
}

/** The beds in `data`, by Preset id. */
export function noiseBeds(
  data: Readonly<Record<string, unknown>> = DATA,
): ReadonlyMap<string, NoiseBed> {
  const out = new Map<string, NoiseBed>();
  for (const [path, value] of Object.entries(data)) {
    const match = /([^/]+)\/bed\.json$/.exec(path);
    if (!match) continue;
    const [, folder] = match as unknown as [string, string];
    const problems = bedProblems(folder, value);
    if (problems.length > 0) throw new Error(problems.join('; '));
    out.set(folder, value as NoiseBed);
  }
  return out;
}

/** Every bed this build carries. */
export const NOISE_BEDS: ReadonlyMap<string, NoiseBed> = noiseBeds();

/** The bed for a Preset, or null (the live engine plays). */
export function noiseBedFor(presetId: string | null): NoiseBed | null {
  return presetId ? (NOISE_BEDS.get(presetId) ?? null) : null;
}

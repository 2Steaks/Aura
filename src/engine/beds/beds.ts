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
export interface BedChunk {
  /** Relative to the app's base / pieces base URL. */
  readonly url: string;
  readonly start_frame: number;
  readonly end_frame: number;
  readonly core_start_frame: number;
  readonly core_end_frame: number;
  readonly bytes: number;
  readonly sha256: string;
}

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

/** The beds in `data`, by Preset id. */
export function noiseBeds(
  data: Readonly<Record<string, unknown>> = DATA,
): ReadonlyMap<string, NoiseBed> {
  const out = new Map<string, NoiseBed>();
  for (const [path, value] of Object.entries(data)) {
    const match = /beds\/([^/]+)\/bed\.json$/.exec(path);
    if (!match) continue;
    const [, folder] = match as unknown as [string, string];
    const bed = value as NoiseBed;
    if (bed.preset !== folder) {
      throw new Error(`beds/${folder}: the folder and bed.json name different presets`);
    }
    out.set(folder, bed);
  }
  return out;
}

/** Every bed this build carries. */
export const NOISE_BEDS: ReadonlyMap<string, NoiseBed> = noiseBeds();

/** The bed for a Preset, or null (the live engine plays). */
export function noiseBedFor(presetId: string | null): NoiseBed | null {
  return presetId ? (NOISE_BEDS.get(presetId) ?? null) : null;
}

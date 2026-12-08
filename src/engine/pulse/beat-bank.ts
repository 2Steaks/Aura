/**
 * The Pulse's recorded hits (ADR 0022): what the engine needs to know of each one, and the bank
 * the composition root hands it once the files are decoded. The files and their manifest
 * (`beat-bank.json`) are made by soundscape-skills' `tools/aura/beat-samples/`; the engine never fetches anything
 * (architecture §2), so the app loads them and calls `engine.setBeatSamples`.
 */
import manifest from './beat-bank.json';

/**
 * The kits, in the order the Pulse's `kit` Parameter counts them (0 is the default). Data, not
 * code: a kit is its sets in the manifest, each with the gain that levels it (soundscape-skills' `tools/aura/beat-samples/`).
 */
export const BEAT_KITS: readonly string[] = manifest.kits;
export type BeatKit = string;
export type BeatVoice = 'thump' | 'kick' | 'tone' | 'shaker' | 'tick';
export type BeatLayer = 'soft' | 'mid' | 'hard';

/** One recorded hit as the manifest lists it. */
export interface BeatSampleEntry {
  /** Path relative to the app's base URL, e.g. `beats/kick-machine-mid.mp3`. */
  readonly file: string;
  readonly layer: BeatLayer;
  /** The MIDI key it was played on: for the tone, its pitch. */
  readonly key: number;
}

export interface BeatSampleSet {
  readonly voice: BeatVoice;
  /** `any` for the tone, which both kits share. */
  readonly kit: BeatKit | 'any';
  readonly samples: readonly BeatSampleEntry[];
  /**
   * The gain that plays this set's hits (normalised to a −1 dBFS peak) at the synthesised Style's
   * loudness (ADR 0022), measured per voice and kit.
   */
  readonly gain: number;
}

/** Every recorded hit, by set id (`kick-machine`, `tone`, ...). */
export const BEAT_SAMPLE_SETS = manifest.sets as unknown as Readonly<Record<string, BeatSampleSet>>;

/** A decoded hit, ready to play. */
export interface BeatSample {
  readonly buffer: AudioBuffer;
  readonly layer: BeatLayer;
  readonly key: number;
  /** Seconds into the buffer where the hit begins (past any decoder padding). */
  readonly offset: number;
  /** Its set's levelling gain. */
  readonly gain: number;
}

/** The decoded hits by voice and kit; the tone under kit `any`. */
export type BeatSampleBank = ReadonlyMap<string, readonly BeatSample[]>;

const setKey = (voice: BeatVoice, kit: BeatKit | 'any') => `${voice}:${kit}`;

/** A hit starts this long before its first sample above `ONSET_SHARE` of its peak. */
const PRE_ROLL_SECONDS = 0.002;
const ONSET_SHARE = 0.03;

/**
 * Where a decoded hit begins. The files are cut 2 ms before the onset, but an MP3 decoder may add
 * its own padding in front (how much differs between browsers), so the onset is found again here.
 */
export function onsetOffset(buffer: AudioBuffer): number {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
    buffer.getChannelData(c),
  );
  let peak = 0;
  for (const data of channels) for (const sample of data) peak = Math.max(peak, Math.abs(sample));
  if (peak === 0) return 0;
  const threshold = peak * ONSET_SHARE;
  for (let i = 0; i < buffer.length; i++) {
    if (channels.some((data) => Math.abs(data[i] ?? 0) > threshold)) {
      return Math.max(0, i / buffer.sampleRate - PRE_ROLL_SECONDS);
    }
  }
  return 0;
}

/** Build the bank from decoded files, by the manifest's set ids. Sets with no hits are left out. */
export function createBeatBank(
  decoded: ReadonlyMap<string, AudioBuffer>,
  sets: Readonly<Record<string, BeatSampleSet>> = BEAT_SAMPLE_SETS,
): BeatSampleBank {
  const bank = new Map<string, BeatSample[]>();
  for (const set of Object.values(sets)) {
    const samples = set.samples.flatMap(({ file, layer, key }) => {
      const buffer = decoded.get(file);
      return buffer ? [{ buffer, layer, key, offset: onsetOffset(buffer), gain: set.gain }] : [];
    });
    if (samples.length > 0) bank.set(setKey(set.voice, set.kit), samples);
  }
  return bank;
}

/** The hits a voice plays in a kit, or none (the Pulse then synthesises it). */
export function samplesFor(
  bank: BeatSampleBank | null,
  voice: BeatVoice,
  kit: BeatKit,
): readonly BeatSample[] {
  if (!bank) return [];
  return bank.get(setKey(voice, voice === 'tone' ? 'any' : kit)) ?? [];
}

/** The strength recorded for a hit at `level` (its pattern level, 0–1). */
export function layerFor(level: number, layers: readonly BeatLayer[]): BeatLayer {
  const wanted: BeatLayer = level >= 0.75 ? 'hard' : level >= 0.45 ? 'mid' : 'soft';
  if (layers.includes(wanted)) return wanted;
  // Two strengths (the tone): mid takes the harder.
  return wanted === 'mid' && layers.includes('hard') ? 'hard' : (layers[0] ?? wanted);
}

/** Frequency of MIDI key `key`, Hz. */
export const keyHz = (key: number) => 440 * 2 ** ((key - 69) / 12);

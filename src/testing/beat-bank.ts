/**
 * Test support: the Pulse's real recorded hits (ADR 0022), fetched from `public/beats/` through
 * Vitest's server and decoded, as the app decodes them. Cached for the test file.
 */
import {
  BEAT_SAMPLE_SETS,
  createBeatBank,
  type BeatSampleBank,
} from '../engine/asset-manifests.ts';
import { SAMPLE_RATE } from './render-harness.ts';

let decoded: Promise<Map<string, AudioBuffer>> | null = null;

/** Every file the manifest lists, decoded at the test sample rate. */
export function decodedBeatFiles(): Promise<Map<string, AudioBuffer>> {
  decoded ??= (async () => {
    const context = new OfflineAudioContext({
      numberOfChannels: 2,
      length: 1,
      sampleRate: SAMPLE_RATE,
    });
    const files = [
      ...new Set(Object.values(BEAT_SAMPLE_SETS).flatMap((set) => set.samples.map((s) => s.file))),
    ];
    const entries = await Promise.all(
      files.map(async (file): Promise<[string, AudioBuffer]> => {
        const response = await fetch(`/${file}`);
        if (!response.ok) throw new Error(`${file}: ${response.status}`);
        return [file, await context.decodeAudioData(await response.arrayBuffer())];
      }),
    );
    return new Map(entries);
  })();
  return decoded;
}

export async function realBeatBank(): Promise<BeatSampleBank> {
  return createBeatBank(await decodedBeatFiles());
}

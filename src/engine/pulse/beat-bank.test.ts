/**
 * The Pulse's recorded hits (ADR 0022): the files soundscape-skills' `tools/aura/beat-samples/` made, as the browser
 * decodes them, and the bank's choices of strength and pitch.
 */
import { describe, expect, it } from 'vitest';
import { decodedBeatFiles } from '../../testing/beat-bank.ts';
import {
  BEAT_KITS,
  BEAT_SAMPLE_SETS,
  createBeatBank,
  keyHz,
  layerFor,
  onsetOffset,
  samplesFor,
} from './beat-bank.ts';

const peakOf = (buffer: AudioBuffer) => {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    for (const sample of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(sample));
  }
  return peak;
};

describe('the recorded hits', () => {
  it('cover every drum voice in both kits at three strengths, and the tone at two', () => {
    for (const voice of ['thump', 'kick', 'shaker', 'tick'] as const) {
      for (const kit of BEAT_KITS) {
        const set = Object.values(BEAT_SAMPLE_SETS).find((s) => s.voice === voice && s.kit === kit);
        expect(set?.samples.map((s) => s.layer).sort(), `${voice} ${kit}`).toEqual([
          'hard',
          'mid',
          'soft',
        ]);
      }
    }
    const tone = Object.values(BEAT_SAMPLE_SETS).find((s) => s.voice === 'tone');
    expect(new Set(tone?.samples.map((s) => s.layer))).toEqual(new Set(['soft', 'hard']));
  });

  it('reach every tone pitch the Pulse can ask for within a semitone (160–660 Hz)', () => {
    const tone = Object.values(BEAT_SAMPLE_SETS).find((s) => s.voice === 'tone');
    const keys = [...new Set(tone?.samples.map((s) => s.key))];
    for (let hz = 160; hz <= 660; hz *= 2 ** (1 / 48)) {
      const nearest = Math.min(...keys.map((key) => Math.abs(12 * Math.log2(hz / keyHz(key)))));
      expect(nearest, `${hz.toFixed(1)} Hz`).toBeLessThanOrEqual(1.01);
    }
  });

  it('all decode: stereo, short, starting at their onset and ending in silence', async () => {
    const files = await decodedBeatFiles();
    const listed = Object.values(BEAT_SAMPLE_SETS).flatMap((set) => set.samples);
    expect(files.size).toBe(listed.length);
    for (const [file, buffer] of files) {
      expect(buffer.numberOfChannels, file).toBe(2);
      expect(buffer.duration, file).toBeGreaterThan(0.05);
      expect(buffer.duration, file).toBeLessThan(2);
      // Normalised to −1 dBFS when cut; MP3 moves a peak by a little.
      expect(20 * Math.log10(peakOf(buffer)), file).toBeGreaterThan(-3);
      expect(20 * Math.log10(peakOf(buffer)), file).toBeLessThan(1);
      // The hit begins within the first 60 ms, whatever padding the decoder added.
      expect(onsetOffset(buffer), file).toBeLessThan(0.06);
      // The last 5 ms are at least 50 dB under the peak: no hit is cut off mid-sound.
      const tail = Math.round(0.005 * buffer.sampleRate);
      let last = 0;
      for (let c = 0; c < 2; c++) {
        const data = buffer.getChannelData(c);
        for (let i = data.length - tail; i < data.length; i++)
          last = Math.max(last, Math.abs(data[i] ?? 0));
      }
      expect(20 * Math.log10(last / peakOf(buffer) || 1e-12), file).toBeLessThan(-50);
    }
  });
});

describe('the bank', () => {
  it('finds a hit 2 ms before its onset, past any padding in front', () => {
    const buffer = new AudioBuffer({ numberOfChannels: 2, length: 4800, sampleRate: 48_000 });
    // 20 ms of decoder padding, then a hit.
    buffer.getChannelData(0)[960] = 1;
    buffer.getChannelData(1)[961] = 0.5;
    expect(onsetOffset(buffer)).toBeCloseTo(0.02 - 0.002, 6);
    expect(onsetOffset(new AudioBuffer({ length: 10, sampleRate: 48_000 }))).toBe(0);
  });

  it('takes the strength nearest a hit level, and the harder of two for mid', () => {
    expect(layerFor(1, ['soft', 'mid', 'hard'])).toBe('hard');
    expect(layerFor(0.6, ['soft', 'mid', 'hard'])).toBe('mid');
    expect(layerFor(0.3, ['soft', 'mid', 'hard'])).toBe('soft');
    expect(layerFor(0.6, ['soft', 'hard'])).toBe('hard');
    expect(layerFor(0.3, ['soft', 'hard'])).toBe('soft');
  });

  it('serves each voice by kit, the tone to both, and nothing without a bank', async () => {
    const bank = createBeatBank(await decodedBeatFiles());
    expect(samplesFor(bank, 'kick', 'acoustic')).toHaveLength(3);
    expect(samplesFor(bank, 'kick', 'machine')).toHaveLength(3);
    expect(samplesFor(bank, 'kick', 'acoustic')[0]?.buffer).not.toBe(
      samplesFor(bank, 'kick', 'machine')[0]?.buffer,
    );
    expect(samplesFor(bank, 'tone', 'machine')).toBe(samplesFor(bank, 'tone', 'acoustic'));
    expect(samplesFor(null, 'kick', 'acoustic')).toEqual([]);
    // A file that didn't load leaves its set out, not broken.
    const partial = createBeatBank(new Map());
    expect(samplesFor(partial, 'thump', 'acoustic')).toEqual([]);
  });
});

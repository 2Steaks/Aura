/**
 * The app's recorded assets installed on an engine (architecture review, candidate 4): one
 * decode cache per context, one failure policy, the banks offered once the sound has started,
 * and a rendered bed that follows the snapshot without a stale load ever landing.
 */
import { describe, expect, it, vi } from 'vitest';
import type { NoiseBed } from '../engine/asset-manifests.ts';
import type { Engine, EngineSnapshot, QualityTier } from '../engine/index.ts';
import { encodeWav } from '../testing/wav.ts';
import { createEngineAssets } from './engine-assets.ts';

const PHRASES = ['beats/kick-machine-mid.mp3', 'beats/kick-machine-soft.mp3'];

interface Call {
  readonly method: string;
  readonly args: readonly unknown[];
}

/** The methods the assets use, recording each call; the snapshot is what the test scripts. */
function fakeEngine(initial: { qualityTier?: QualityTier; preset?: string | null } = {}) {
  const calls: Call[] = [];
  let snapshot: EngineSnapshot = {
    qualityTier: initial.qualityTier ?? 'full',
    preset: initial.preset ?? null,
  } as unknown as EngineSnapshot;
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
    };
  const engine = {
    setBeatSamples: record('setBeatSamples'),
    setRecordedBank: record('setRecordedBank'),
    setRecordingFetch: record('setRecordingFetch'),
    setNoiseBed: record('setNoiseBed'),
    getState: () => snapshot,
  } as unknown as Engine;
  return {
    engine,
    calls,
    setState(next: { qualityTier?: QualityTier; preset?: string | null }) {
      snapshot = { ...snapshot, ...next };
    },
    last(method: string) {
      return calls.filter((call) => call.method === method).at(-1)?.args[0];
    },
  };
}

/** The bytes of a tiny float WAV: enough for the decoder, silent to the ear. */
function wav(context: BaseAudioContext): ArrayBuffer {
  const buffer = context.createBuffer(1, 800, 16_000);
  return encodeWav(buffer).slice().buffer as ArrayBuffer;
}

function bed(preset: string, url: string): NoiseBed {
  return {
    preset,
    seed: 1,
    seconds: 0.05,
    sample_rate: 16_000,
    encoder_delay_frames: 0,
    chunks: [
      {
        url,
        start_frame: 0,
        end_frame: 800,
        core_start_frame: 0,
        core_end_frame: 800,
        bytes: 0,
        sha256: '0'.repeat(64),
      },
    ],
  };
}

describe('installing the recorded banks', () => {
  it('decodes the beat hits and the recorded sets once per context, on every engine', async () => {
    const context = new AudioContext();
    try {
      const assets = createEngineAssets<AudioContext>({
        base: '/',
        bankDelayMs: 0,
        recordedSets: { test: { files: PHRASES } },
      });
      const first = fakeEngine();
      await assets.install(context, first.engine);
      expect(first.last('setBeatSamples')).toBeInstanceOf(Map);
      const recorded = first.last('setRecordedBank') as Map<string, AudioBuffer[]>;
      expect(recorded.get('test')).toHaveLength(2);

      // A recovered engine gets the same banks, without another decode.
      const second = fakeEngine();
      await assets.install(context, second.engine);
      expect(second.last('setBeatSamples')).toBeInstanceOf(Map);
      expect(
        (second.last('setRecordedBank') as Map<string, AudioBuffer[]>).get('test'),
      ).toHaveLength(2);
    } finally {
      await context.close();
    }
  });

  it('keeps what loads, drops a set with none, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const context = new AudioContext();
    try {
      const assets = createEngineAssets<AudioContext>({
        base: '/',
        bankDelayMs: 0,
        recordedSets: {
          some: { files: [...PHRASES, 'recorded/nowhere.mp3'] },
          none: { files: ['recorded/nowhere.mp3'] },
        },
        fetchBytes: async (url) => {
          if (url.includes('nowhere')) throw new Error('missing');
          const response = await fetch(url);
          if (!response.ok) throw new Error(`${url}: ${response.status}`);
          return response.arrayBuffer();
        },
      });
      const engine = fakeEngine();
      await assets.install(context, engine.engine);
      const bank = engine.last('setRecordedBank') as Map<string, AudioBuffer[]>;
      expect(bank.get('some')).toHaveLength(2);
      expect(bank.has('none')).toBe(false);
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      await context.close();
    }
  });

  it('serves the pieces and beds from their own base, without holding their bytes', async () => {
    const context = new AudioContext();
    try {
      const urls: string[] = [];
      const assets = createEngineAssets<AudioContext>({
        base: '/app/',
        piecesBase: '/pieces/',
        bankDelayMs: 0,
        fetchBytes: async (url) => {
          urls.push(url);
          return wav(context);
        },
      });
      const engine = fakeEngine();
      await assets.install(context, engine.engine);
      const fetchChunk = engine.last('setRecordingFetch') as (url: string) => Promise<ArrayBuffer>;
      await fetchChunk('piece/chunk.mp3');
      expect(urls).toContain('/pieces/piece/chunk.mp3');
    } finally {
      await context.close();
    }
  });
});

describe('the rendered bed follows the snapshot', () => {
  it('installs a reduced-tier Preset’s bed and clears it on the full tier', async () => {
    const context = new AudioContext();
    try {
      const assets = createEngineAssets<AudioContext>({
        bedFor: (preset) => (preset === 'test-bed' ? bed('test-bed', 'bed.wav') : null),
        fetchBytes: async () => wav(context),
      });
      const engine = fakeEngine({ qualityTier: 'reduced', preset: 'test-bed' });
      await assets.update(context, engine.engine);
      const bank = engine.last('setNoiseBed') as { bed: NoiseBed } | null;
      expect(bank?.bed.preset).toBe('test-bed');

      engine.setState({ qualityTier: 'full' });
      await assets.update(context, engine.engine);
      expect(engine.last('setNoiseBed')).toBeNull();
    } finally {
      await context.close();
    }
  });

  it('drops a bed request overtaken by a newer one', async () => {
    const context = new AudioContext();
    try {
      const assets = createEngineAssets<AudioContext>({
        bedFor: (preset) => bed(preset, `${preset}.wav`),
        fetchBytes: async (url) => {
          // 'a' resolves after 'b', so only the newest request may land.
          if (url.includes('a.wav')) await new Promise((resolve) => setTimeout(resolve, 30));
          return wav(context);
        },
      });
      const engine = fakeEngine({ qualityTier: 'reduced', preset: 'a' });
      const first = assets.update(context, engine.engine);
      engine.setState({ preset: 'b' });
      await assets.update(context, engine.engine);
      await first;
      const bank = engine.last('setNoiseBed') as { bed: NoiseBed } | null;
      expect(bank?.bed.preset).toBe('b');
    } finally {
      await context.close();
    }
  });
});

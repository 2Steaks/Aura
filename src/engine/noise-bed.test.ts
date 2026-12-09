/**
 * The rendered noise bed path (ADR 0031), through the facade: on the reduced tier, Coloured
 * noise plays the bed instead of live synthesis, with its own room and no engine sends; the
 * full tier keeps synthesising. A tiny two-chunk bed is built in memory, so the test needs no
 * asset: the first chunk is handed in decoded and the second comes through the fetch.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertRmsWithin,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { encodeWav, saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MODE_DEFINITIONS,
  PRESETS,
  noiseBedFor,
} from './index.ts';
import type { NoiseBed } from './beds/beds.ts';
import type { NoiseBedBank } from './beds/player.ts';
import type { ControlClock } from './clock/control-clock.ts';
import type { LayerContext } from './layers/layer.ts';
import { organicNoiseLayer } from './layers/organic-noise.ts';

const RATE = 48_000;
const CHUNK_SECONDS = 1;

/** A deterministic noise chunk. */
function noiseBuffer(seed: number): AudioBuffer {
  const length = RATE * CHUNK_SECONDS;
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: RATE });
  let state = seed >>> 0;
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      state = (state * 1664525 + 1013904223) >>> 0;
      data[i] = (state / 2 ** 32 - 0.5) * 0.1;
    }
  }
  return buffer;
}

function tinyBed(): { bank: NoiseBedBank; second: AudioBuffer } {
  const first = noiseBuffer(1);
  const second = noiseBuffer(2);
  const frames = RATE * CHUNK_SECONDS;
  const bed: NoiseBed = {
    preset: 'deep-focus.soft-noise',
    seed: 1,
    seconds: 2 * CHUNK_SECONDS,
    sample_rate: RATE,
    encoder_delay_frames: 0,
    chunks: [
      {
        url: 'beds/test/bed-000.wav',
        start_frame: 0,
        end_frame: frames,
        core_start_frame: 0,
        core_end_frame: frames,
        bytes: 0,
        sha256: '',
      },
      {
        url: 'beds/test/bed-001.wav',
        start_frame: frames,
        end_frame: frames * 2,
        core_start_frame: frames,
        core_end_frame: frames * 2,
        bytes: 0,
        sha256: '',
      },
    ],
  };
  const bank: NoiseBedBank = {
    bed,
    first,
    fetch: (url) =>
      url.endsWith('bed-001.wav')
        ? Promise.resolve(encodeWav(second).buffer as ArrayBuffer)
        : Promise.reject(new Error(`unexpected bed chunk ${url}`)),
  };
  return { bank, second };
}

async function render(
  qualityTier: 'full' | 'reduced',
  seconds = FADE_IN_SECONDS + 3,
): Promise<{ rendered: AudioBuffer; noiseSource: string }> {
  const context = offlineContext(seconds);
  const { bank } = tinyBed();
  const engine = createEngine({
    context,
    random: createRandomSource(1),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
    qualityTier,
    ...(qualityTier === 'reduced' ? { noiseBed: bank } : {}),
  });
  engine.setMode('deep-focus', 'deep-focus.soft-noise');
  engine.start();
  const noiseSource = engine.getState().noiseSource;
  return { rendered: await context.startRendering(), noiseSource };
}

describe('the rendered noise bed', () => {
  it('plays on the reduced tier, reported as the bed source', async () => {
    const { rendered, noiseSource } = await render('reduced');
    expect(noiseSource).toBe('bed');
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    // After the fade-in, the bed is sounding; the 2 s bed loops for the length of the render.
    expect(assertRmsWithin(rendered, {}, { from: FADE_IN_SECONDS + 0.1 })).toBeGreaterThan(0);
  });

  it('leaves the full tier on live synthesis', async () => {
    const { noiseSource } = await render('full');
    expect(noiseSource).toBe('live');
  });
});

describe('the real rendered bed', () => {
  it(
    'plays and loops the encoded 15-minute bed without a click',
    { timeout: 1_800_000 },
    async () => {
      const bed = noiseBedFor('deep-focus.soft-noise');
      const firstChunk = bed?.chunks[0];
      if (!bed || !firstChunk) return; // no bed metadata in this build
      const fetchBytes = async (url: string) => {
        const response = await fetch(`/${url}`);
        if (!response.ok) throw new Error(`${url}: ${response.status}`);
        return response.arrayBuffer();
      };
      let first: AudioBuffer;
      try {
        first = await offlineContext(1).decodeAudioData(await fetchBytes(firstChunk.url));
      } catch {
        return; // a clone without the bed audio: nothing to play
      }
      const seconds = bed.seconds + 10;
      const context = offlineContext(seconds);
      const engine = createEngine({
        context,
        random: createRandomSource(1),
        presets: PRESETS,
        modes: MODE_DEFINITIONS,
        qualityTier: 'reduced',
        noiseBed: { bed, first, fetch: fetchBytes },
      });
      engine.setMode('deep-focus', 'deep-focus.soft-noise');
      engine.start();
      expect(engine.getState().noiseSource).toBe('bed');
      const rendered = await context.startRendering();
      await saveRender(rendered, 'noise-bed-phone-900s');
      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
      assertNoSilence(rendered, { from: 0.2 });
      expect(assertRmsWithin(rendered, {}, { from: FADE_IN_SECONDS + 1 })).toBeGreaterThan(0);
    },
  );
});

/** A clock that counts live subscribers, so a released Bloom's tick is visible. */
function countingClock(): { clock: ControlClock; subscribers: () => number } {
  const ticks = new Set<() => unknown>();
  return {
    clock: {
      every(tick) {
        ticks.add(tick);
        tick();
        return () => ticks.delete(tick);
      },
      dispose() {
        ticks.clear();
      },
    },
    subscribers: () => ticks.size,
  };
}

describe('releasing a bed Bloom', () => {
  it('detaches the bed tick when the Bloom falls silent, including after a crossfade', async () => {
    const context = offlineContext(2);
    const { bank } = tinyBed();
    const clock = countingClock();
    const layer = organicNoiseLayer.create({
      context,
      random: createRandomSource(1),
      soundscape: () => {
        throw new Error('the bed branch reads no Soundscape');
      },
      clock: clock.clock,
      worklets: false,
      quality: () => ({ preRenderedNoise: true }) as never,
      beatSamples: () => null,
      noiseBed: () => bank,
    } as unknown as LayerContext);

    layer.start();
    expect(clock.subscribers()).toBe(1);
    // A crossfade builds a second bed Bloom; both must leave the clock when they end.
    layer.transition?.(0.5);
    expect(clock.subscribers()).toBe(2);
    layer.stop(0.5);
    await context.startRendering();
    expect(clock.subscribers()).toBe(0);
    layer.dispose();
  });
});

describe('a bed for another Preset', () => {
  it('is ignored rather than played under the wrong Soundscape', () => {
    const context = offlineContext(1);
    const { bank } = tinyBed();
    const wrong = { ...bank, bed: { ...bank.bed, preset: 'relax.nature' } };
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: PRESETS,
      modes: MODE_DEFINITIONS,
      qualityTier: 'reduced',
    });
    engine.setMode('deep-focus', 'deep-focus.soft-noise');
    engine.setNoiseBed(wrong);
    expect(engine.getState().noiseSource).toBe('live');
    engine.dispose();
  });
});

describe('leaving the bed', () => {
  it('reports live again when the preset changes away from it', () => {
    const context = offlineContext(1);
    const { bank } = tinyBed();
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: PRESETS,
      modes: MODE_DEFINITIONS,
      qualityTier: 'reduced',
      noiseBed: bank,
    });
    engine.setMode('deep-focus', 'deep-focus.soft-noise');
    engine.start();
    expect(engine.getState().noiseSource).toBe('bed');
    engine.setMode('deep-focus');
    expect(engine.getState().noiseSource).toBe('live');
    engine.stop(0);
    engine.dispose();
  });
});

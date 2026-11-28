/**
 * The listener's master volume (handoff 5, ui-experience ticket 03): loudness only, after the
 * limiter, so it scales the output exactly and changes nothing else; moves never click.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, type Engine } from './index.ts';
import { volumeGain } from './master-bus.ts';

const SPAN = { from: FADE_IN_SECONDS + 1 };

async function render(
  seconds: number,
  setUp: (engine: Engine, context: OfflineAudioContext) => void,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(3) });
  setUp(engine, context);
  engine.start();
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  return rendered;
}

const rms = (buffer: AudioBuffer) => assertRmsWithin(buffer, {}, SPAN);

describe('master volume', () => {
  it('scales the output by its taper and nothing else', async () => {
    const full = await render(16, () => {});
    const half = await render(16, (engine) => engine.setVolume(0.5));
    // The cubic taper: 0.5 is 0.125 in gain, about −18 dB.
    expect(volumeGain(0.5)).toBeCloseTo(0.125, 6);
    expect(rms(half) / rms(full)).toBeCloseTo(0.125, 3);
    // Sample for sample the same sound, only quieter.
    const a = full.getChannelData(0);
    const b = half.getChannelData(0);
    let worst = 0;
    for (let i = 0; i < a.length; i++)
      worst = Math.max(worst, Math.abs((a[i] ?? 0) * 0.125 - (b[i] ?? 0)));
    expect(worst).toBeLessThan(1e-6);
  });

  it('0 is silence; 1 is the level as designed', async () => {
    const silent = await render(10, (engine) => engine.setVolume(0));
    assertPeakBelow(silent, 1e-7);
    const full = await render(10, () => {});
    const one = await render(10, (engine) => engine.setVolume(1));
    expect(rms(one)).toBeCloseTo(rms(full), 6);
  });

  it('moves glide without clicks, even dragged end to end every 50 ms', async () => {
    const rendered = await render(20, (engine, context) => {
      for (let t = 10; t < 14; t += 0.05) {
        const value = Math.round((t - 10) / 0.05) % 2 === 0 ? 0.05 : 1;
        at(context, t, () => engine.setVolume(value));
      }
    });
    assertNoClicks(rendered);
    assertPeakBelow(rendered, 10 ** (-1 / 20));
  });

  it('is reported in the snapshot, clamped; non-finite values are ignored', () => {
    const engine = createEngine({ context: offlineContext(1) });
    expect(engine.getState().volume).toBe(1);
    engine.setVolume(0.4);
    expect(engine.getState().volume).toBe(0.4);
    engine.setVolume(3);
    expect(engine.getState().volume).toBe(1);
    engine.setVolume(Number.NaN);
    expect(engine.getState().volume).toBe(1);
    engine.setVolume(-1);
    expect(engine.getState().volume).toBe(0);
    engine.dispose();
  });
});

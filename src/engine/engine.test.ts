import { describe, expect, it } from 'vitest';
import { createEngine } from './index.ts';

const SAMPLE_RATE = 48_000;
const PEAK_CEILING = 0.5; // -6 dBFS: the quiet tracer tone must sit well below full scale.
const SILENCE_FLOOR = 1e-3; // -60 dBFS
// A smooth quiet tone moves only a few thousandths per sample; a hard cut jumps by its full level.
const CLICK_THRESHOLD = 0.02;

function renderContext(seconds: number): OfflineAudioContext {
  return new OfflineAudioContext({
    numberOfChannels: 2,
    length: Math.round(SAMPLE_RATE * seconds),
    sampleRate: SAMPLE_RATE,
  });
}

/** Peak absolute sample value across all channels within [fromSeconds, toSeconds). */
function peakOf(buffer: AudioBuffer, fromSeconds = 0, toSeconds = buffer.duration): number {
  const from = Math.round(fromSeconds * buffer.sampleRate);
  const to = Math.min(buffer.length, Math.round(toSeconds * buffer.sampleRate));
  let peak = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = from; i < to; i++) {
      peak = Math.max(peak, Math.abs(data[i] ?? 0));
    }
  }
  return peak;
}

/** Largest sample-to-sample jump across all channels: a click shows up as a spike here. */
function maxStepOf(buffer: AudioBuffer): number {
  let maxStep = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 1; i < data.length; i++) {
      maxStep = Math.max(maxStep, Math.abs((data[i] ?? 0) - (data[i - 1] ?? 0)));
    }
  }
  return maxStep;
}

/** Run `action` at exactly `seconds` into the offline render. */
function at(context: OfflineAudioContext, seconds: number, action: () => void): void {
  void context.suspend(seconds).then(() => {
    try {
      action();
    } finally {
      void context.resume();
    }
  });
}

describe('engine', () => {
  it('makes quiet, non-silent sound after start', async () => {
    const context = renderContext(4);
    const engine = createEngine({ context });

    engine.start();
    const rendered = await context.startRendering();

    const peak = peakOf(rendered);
    expect(peak).toBeGreaterThan(SILENCE_FLOOR);
    expect(peak).toBeLessThan(PEAK_CEILING);
  });

  it('fades in on start instead of jumping to full level', async () => {
    const context = renderContext(3);
    const engine = createEngine({ context });

    engine.start();
    const rendered = await context.startRendering();

    const steady = peakOf(rendered, 2, 3);
    expect(peakOf(rendered, 0, 0.01)).toBeLessThan(steady * 0.1);
    expect(peakOf(rendered, 0, 0.05)).toBeLessThan(steady * 0.5);
  });

  it('fades to silence on stop instead of cutting off', async () => {
    const context = renderContext(5);
    const engine = createEngine({ context });

    engine.start();
    at(context, 2, () => engine.stop());
    const rendered = await context.startRendering();

    const beforeStop = peakOf(rendered, 1.9, 2);
    expect(peakOf(rendered, 2, 2.01)).toBeGreaterThan(beforeStop * 0.9);
    expect(peakOf(rendered, 4, 5)).toBeLessThan(SILENCE_FLOOR / 10);
  });

  it('restarts cleanly when started again during the fade-out', async () => {
    const context = renderContext(6);
    const engine = createEngine({ context });

    engine.start();
    // Off-grid times so nothing happens to line up with a zero crossing and hide a click.
    at(context, 2.03, () => engine.stop());
    at(context, 2.57, () => engine.start());
    const rendered = await context.startRendering();

    expect(maxStepOf(rendered)).toBeLessThan(CLICK_THRESHOLD);
    expect(peakOf(rendered, 5, 6)).toBeGreaterThan(SILENCE_FLOOR);
    expect(peakOf(rendered)).toBeLessThan(PEAK_CEILING);
  });
});

import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  SILENCE_FLOOR,
} from '../testing/audio-assertions.ts';
import { saveRender } from '../testing/wav.ts';
import { createEngine } from './index.ts';

const SAMPLE_RATE = 48_000;
const PEAK_CEILING = 0.5; // -6 dBFS: the quiet tracer tone must sit well below full scale.

function renderContext(seconds: number): OfflineAudioContext {
  return new OfflineAudioContext({
    numberOfChannels: 2,
    length: Math.round(SAMPLE_RATE * seconds),
    sampleRate: SAMPLE_RATE,
  });
}

/** Checks every render must pass, whatever the scenario. */
function assertHealthy(rendered: AudioBuffer): void {
  assertNumericallyClean(rendered);
  assertPeakBelow(rendered, PEAK_CEILING);
  assertNoClicks(rendered);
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
    await saveRender(rendered, 'engine-start');

    assertHealthy(rendered);
    // The fade-in passes -60 dBFS within its first few milliseconds.
    assertNoSilence(rendered, { from: 0.1 });
  });

  it('fades in on start instead of jumping to full level', async () => {
    const context = renderContext(3);
    const engine = createEngine({ context });

    engine.start();
    const rendered = await context.startRendering();

    assertHealthy(rendered);
    const steady = assertPeakBelow(rendered, PEAK_CEILING, { from: 2, to: 3 });
    assertPeakBelow(rendered, steady * 0.1, { to: 0.01 });
    assertPeakBelow(rendered, steady * 0.5, { to: 0.05 });
  });

  it('fades to silence on stop instead of cutting off', async () => {
    const context = renderContext(5);
    const engine = createEngine({ context });

    engine.start();
    at(context, 2, () => engine.stop());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-stop');

    assertHealthy(rendered);
    const beforeStop = assertPeakBelow(rendered, PEAK_CEILING, { from: 1.9, to: 2 });
    const justAfterStop = assertPeakBelow(rendered, PEAK_CEILING, { from: 2, to: 2.01 });
    expect(justAfterStop).toBeGreaterThan(beforeStop * 0.9);
    assertPeakBelow(rendered, SILENCE_FLOOR / 10, { from: 4 });
  });

  it('restarts cleanly when started again during the fade-out', async () => {
    const context = renderContext(6);
    const engine = createEngine({ context });

    engine.start();
    // Off-grid times so nothing happens to line up with a zero crossing and hide a click.
    at(context, 2.03, () => engine.stop());
    at(context, 2.57, () => engine.start());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-restart-during-fade');

    assertHealthy(rendered);
    assertNoSilence(rendered, { from: 0.1 });
  });
});

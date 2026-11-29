/**
 * Every stop time the engine schedules is one every browser accepts (QA, handoff 7, ticket 06).
 * Firefox rejects source stop times beyond about 10⁶–10⁷ s; `Number.MAX_VALUE` as "never" made
 * a start after a pause mid-transition throw there, leaving the app unable to play. Chromium
 * accepts any time, so this records the times instead, through that same path.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { at, offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource, FLAGSHIP_PRESETS, MODE_DEFINITIONS } from './index.ts';

/** Firefox's limit lies between 10⁶ and 10⁷ s; stay under the lower. */
const LARGEST_SAFE_STOP_SECONDS = 2e6;

const original = AudioScheduledSourceNode.prototype.stop;
afterEach(() => {
  AudioScheduledSourceNode.prototype.stop = original;
});

describe('stop times', () => {
  it('stay within every browser’s range, through a pause mid-transition and a restart', async () => {
    const times: number[] = [];
    AudioScheduledSourceNode.prototype.stop = function (when?: number) {
      if (when !== undefined) times.push(when);
      return original.call(this, when);
    };
    const context = offlineContext(40);
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: FLAGSHIP_PRESETS,
      modes: MODE_DEFINITIONS,
    });
    engine.start();
    at(context, 6, () => engine.setMode('creative'));
    at(context, 7, () => engine.setMode('relax'));
    at(context, 8, () => engine.setMode('sleep'));
    at(context, 9, () => engine.setMode('deep-focus'));
    at(context, 10, () => engine.stop());
    at(context, 11, () => engine.start());
    await context.startRendering();
    expect(times.length).toBeGreaterThan(0);
    expect(Math.max(...times)).toBeLessThan(LARGEST_SAFE_STOP_SECONDS);
    expect(times.every((time) => Number.isFinite(time) && time >= 0)).toBe(true);
  });
});

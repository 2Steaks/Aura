/**
 * Interruptions (handoff 6, local-first ticket 07): when the system cuts the output, the
 * engine silences at that moment (inaudible: the system has already cut the sound), and the
 * next start fades in from silence instead of jumping back at full level.
 *
 * Offline there is no system cut, so the render does contain the step at the interruption
 * itself; in a real interruption the context is suspended there and nothing is heard. What
 * matters is everything after it.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource } from './index.ts';

const INTERRUPTED_AT = 8;
const RESUMED_AT = 11;

describe('interrupt', () => {
  it('silences at once; the next start fades in from silence, click-free', async () => {
    const context = offlineContext(20);
    const engine = createEngine({ context, random: createRandomSource(2) });
    engine.start();
    at(context, INTERRUPTED_AT, () => engine.interrupt());
    at(context, RESUMED_AT, () => engine.start());
    const rendered = await context.startRendering();
    assertNumericallyClean(rendered);
    // Silent through the interruption…
    assertPeakBelow(rendered, 1e-6, { from: INTERRUPTED_AT + 0.05, to: RESUMED_AT });
    // …and no click from just after the cut to the end, the resume included.
    assertNoClicks(rendered, undefined, { from: INTERRUPTED_AT + 0.05 });
    // A fade-in: the first half second after resuming is far quieter than the sound before.
    const level = (from: number, to: number) =>
      levelOverTime(rendered, to - from, { from, to })[0]?.rms ?? 0;
    const before = level(INTERRUPTED_AT - 2, INTERRUPTED_AT);
    expect(level(RESUMED_AT, RESUMED_AT + 0.5)).toBeLessThan(before * 0.3);
    expect(level(RESUMED_AT + 6, RESUMED_AT + 8)).toBeGreaterThan(before * 0.5);
  });

  it('is reported as not playing, and is a no-op when stopped', () => {
    const engine = createEngine({ context: offlineContext(1) });
    engine.interrupt();
    expect(engine.getState().playing).toBe(false);
    engine.start();
    engine.interrupt();
    expect(engine.getState().playing).toBe(false);
    engine.dispose();
  });
});

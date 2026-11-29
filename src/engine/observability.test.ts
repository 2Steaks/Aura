/**
 * Engine observability (QA, handoff 7, ticket 01): the snapshot reports what the graph is doing,
 * read from the graph: the limiter's gain reduction (none at normal levels, plenty when driven
 * hard), and the volume and Layer levels as currently heard, converging after their glides; and
 * the event node count returns to its baseline after a stop and after dispose.
 */
import { describe, expect, it } from 'vitest';
import { at, offlineContext } from '../testing/render-harness.ts';
import { createEngine, createRandomSource, type EngineSnapshot } from './index.ts';
import { createEngineWithDrive } from './engine.ts';
import { VOLUME_SMOOTHING_SECONDS } from './master-bus.ts';

describe('observed engine state', () => {
  it('the limiter reports no reduction at normal levels', async () => {
    const context = offlineContext(12);
    const engine = createEngine({ context, random: createRandomSource(1) });
    engine.start();
    const readings: number[] = [];
    for (let t = 4; t < 12; t += 0.5) {
      at(context, t, () => readings.push(engine.getState().observed.limiterReductionDb));
    }
    await context.startRendering();
    expect(Math.max(...readings)).toBeLessThan(0.1);
  });

  it('the limiter reports its reduction when the bus is driven hard', async () => {
    const context = offlineContext(8);
    const engine = createEngineWithDrive({ context, random: createRandomSource(1) }, 30);
    engine.start();
    const readings: number[] = [];
    for (let t = 4; t < 8; t += 0.5) {
      at(context, t, () => readings.push(engine.getState().observed.limiterReductionDb));
    }
    await context.startRendering();
    expect(Math.max(...readings)).toBeGreaterThan(3);
  });

  it('volume and a Layer level converge on their targets after the glide', async () => {
    const context = offlineContext(10);
    const engine = createEngine({ context, random: createRandomSource(1) });
    engine.start();
    let during: EngineSnapshot | null = null;
    let after: EngineSnapshot | null = null;
    at(context, 5, () => {
      engine.setVolume(0.3);
      engine.setLayerLevel('organic-noise', 0.2);
    });
    at(context, 5 + VOLUME_SMOOTHING_SECONDS / 4, () => (during = engine.getState()));
    at(context, 8, () => (after = engine.getState()));
    await context.startRendering();
    const mid = during as EngineSnapshot | null;
    const end = after as EngineSnapshot | null;
    // Mid-glide: between where it was and where it's going.
    expect(mid?.observed.volume).toBeGreaterThan(0.3);
    expect(mid?.observed.volume).toBeLessThan(1);
    // Settled: the target, as set.
    expect(end?.observed.volume).toBeCloseTo(0.3, 3);
    expect(end?.observed.layerLevels['organic-noise']).toBeCloseTo(0.2, 2);
    expect(end?.volume).toBe(0.3);
  });

  it('event nodes return to their baseline after a stop, and to nothing after dispose', async () => {
    const context = offlineContext(40);
    const engine = createEngine({
      context,
      random: createRandomSource(3),
      soundscapes: { 'deep-focus': { texture: { eventsPerMinute: { min: 20, max: 24 } } } },
    });
    const baseline = engine.getState().events.nodes;
    engine.start();
    let busy = 0;
    let afterStop = -1;
    for (let t = 2; t < 20; t += 1)
      at(context, t, () => (busy = Math.max(busy, engine.getState().events.nodes)));
    at(context, 20, () => engine.stop());
    at(context, 38, () => (afterStop = engine.getState().events.nodes));
    await context.startRendering();
    expect(busy).toBeGreaterThan(baseline);
    expect(afterStop).toBe(baseline);
    engine.dispose();
    expect(engine.getState().events.nodes).toBe(0);
  });
});

/**
 * The extra sources' lifecycle (architecture review, candidate 5): every source starts, fades,
 * winds down (where it knows how) and disposes together.
 */
import { describe, expect, it } from 'vitest';
import { createExtraSources, type ExtraSource } from './extra-sources.ts';

function source(id: string, windDown: boolean) {
  const calls: string[] = [];
  const output = { id } as unknown as AudioNode;
  const value: ExtraSource = {
    output,
    start: () => calls.push('start'),
    stop: (seconds) => calls.push(`stop ${seconds}`),
    dispose: (seconds) => calls.push(`dispose ${seconds}`),
    ...(windDown ? { setWindDown: (progress) => calls.push(`wind ${progress}`) } : {}),
  };
  return { value, calls, output };
}

describe('the extra sources', () => {
  it('starts, stops and disposes every source together, in order', () => {
    const nature = source('nature', true);
    const lanes = source('recorded', false);
    const piece = source('piece', true);
    const extras = createExtraSources([nature.value, lanes.value, piece.value]);
    extras.start();
    extras.stop(2.5);
    extras.dispose(1);
    expect(extras.outputs).toEqual([nature.output, lanes.output, piece.output]);
    for (const each of [nature, lanes, piece]) {
      expect(each.calls).toEqual(['start', 'stop 2.5', 'dispose 1']);
    }
  });

  it('winds down only the sources that know how', () => {
    const nature = source('nature', true);
    const lanes = source('recorded', false);
    const piece = source('piece', true);
    const extras = createExtraSources([nature.value, lanes.value, piece.value]);
    extras.setWindDown(0.4);
    expect(nature.calls).toEqual(['wind 0.4']);
    expect(lanes.calls).toEqual([]);
    expect(piece.calls).toEqual(['wind 0.4']);
  });
});

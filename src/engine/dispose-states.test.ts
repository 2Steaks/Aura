/**
 * Dispose from any lifecycle state (QA, handoff 7, ticket 10): before starting, mid fade-in,
 * playing, mid Mode transition, mid stop fade, mid sleep wind-down and after an interruption.
 * Each time the output is exact silence shortly after, nothing clicks on the way, event nodes
 * are released, and every later call is a harmless no-op.
 */
import { describe, expect, it } from 'vitest';
import { assertNoClicks, assertPeakBelow } from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  type Engine,
} from './index.ts';

const DISPOSE_AT = 10;

const STATES: Record<string, (engine: Engine, context: OfflineAudioContext) => void> = {
  'before starting': () => {},
  'mid fade-in': (engine, context) => at(context, DISPOSE_AT - 0.5, () => engine.start()),
  playing: (engine) => engine.start(),
  'mid Mode transition': (engine, context) => {
    engine.start();
    at(context, DISPOSE_AT - 3, () => engine.setMode('relax'));
  },
  'mid stop fade': (engine, context) => {
    engine.start();
    at(context, DISPOSE_AT - 1, () => engine.stop());
  },
  'mid sleep wind-down': (engine) => {
    engine.start();
    engine.setSleepTimer(DISPOSE_AT + 100, 120);
  },
  'after an interruption': (engine, context) => {
    engine.start();
    at(context, DISPOSE_AT - 2, () => engine.interrupt());
  },
};

describe('dispose from any state', () => {
  for (const [state, script] of Object.entries(STATES)) {
    it(`${state}: silent at once, nodes released, later calls harmless`, async () => {
      const context = offlineContext(DISPOSE_AT + 2);
      const engine = createEngine({
        context,
        random: createRandomSource(2),
        presets: FLAGSHIP_PRESETS,
        modes: MODE_DEFINITIONS,
      });
      script(engine, context);
      at(context, DISPOSE_AT, () => engine.dispose());
      const rendered = await context.startRendering();
      // An interruption cuts at once offline, where in reality the system has already
      // suspended the sound: check from just after it.
      assertNoClicks(rendered, undefined, {
        from: state === 'after an interruption' ? DISPOSE_AT - 1.95 : 0,
      });
      assertPeakBelow(rendered, 1e-6, { from: DISPOSE_AT + 0.1 });
      expect(engine.getState().events.nodes).toBe(0);
      expect(() => {
        engine.start();
        engine.setMode('sleep');
        engine.setMacro('intensity', 1);
        engine.interrupt();
        engine.dispose();
      }).not.toThrow();
    }, 60_000);
  }
});
